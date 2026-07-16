import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonical, sha256 } from './canonical.mjs';
import { assertSchema } from './json-schema.mjs';
import { verifySemanticWitnesses } from './semantic-witnesses.mjs';

const rubricV1Schema = JSON.parse(await readFile(
  new URL('../contracts/semantic-rubric.schema.json', import.meta.url),
  'utf8',
));
const rubricV2Schema = JSON.parse(await readFile(
  new URL('../contracts/semantic-rubric-v2.schema.json', import.meta.url),
  'utf8',
));

export function parseSemanticRubric({ bytes }) {
  const rubric = JSON.parse(Buffer.from(bytes).toString('utf8'));
  const schema = rubric.schema_version === 1 ? rubricV1Schema : rubric.schema_version === 2 ? rubricV2Schema : null;
  if (!schema) throw new Error(`unsupported semantic rubric schema version ${rubric.schema_version}`);
  assertSchema(schema, rubric, 'semantic rubric');

  const criterionIds = new Set();
  const propertyIds = new Set();
  const witnessIds = new Set((rubric.witnesses || []).map(witness => witness.witness_id));
  if (witnessIds.size !== (rubric.witnesses || []).length) throw new Error('duplicate semantic witness ID');
  const claimOwners = new Map();
  for (const criterion of rubric.criteria) {
    if (criterionIds.has(criterion.criterion_id)) throw new Error(`duplicate semantic criterion ${criterion.criterion_id}`);
    criterionIds.add(criterion.criterion_id);
    if (rubric.schema_version !== 2) continue;
    const goldHash = sha256(criterion.gold_claim);
    for (const property of criterion.properties) {
      if (!property.property_id.startsWith(`${criterion.criterion_id}-`)) {
        throw new Error(`semantic property is outside criterion namespace: ${property.property_id}`);
      }
      if (propertyIds.has(property.property_id)) throw new Error(`duplicate semantic property ${property.property_id}`);
      propertyIds.add(property.property_id);
      if (!property.accepted_claim_sha256.includes(goldHash)) {
        throw new Error(`${property.property_id}: gold claim is not an admitted full-credit fixture`);
      }
      for (const witnessId of property.witness_ids) {
        if (!witnessIds.has(witnessId)) throw new Error(`${property.property_id}: unknown semantic witness ${witnessId}`);
      }
      for (const claimHash of property.accepted_claim_sha256) {
        const owner = claimOwners.get(claimHash);
        if (owner && owner !== criterion.criterion_id) {
          throw new Error(`semantic claim hash is admitted by multiple criteria: ${claimHash}`);
        }
        claimOwners.set(claimHash, criterion.criterion_id);
      }
    }
  }
  return rubric;
}

export function parseBoundSemanticRubric({ task, bytes }) {
  if (!task?.semantic_rubric) return null;
  if (sha256(bytes) !== task.semantic_rubric.sha256) throw new Error('semantic rubric hash mismatch');
  const rubric = parseSemanticRubric({ bytes });
  if (rubric.task_id !== task.task_id) throw new Error('semantic rubric task id mismatch');

  if (task.snapshot_paths.includes(task.semantic_rubric.ref)) throw new Error('semantic rubric is present in task snapshot');
  for (const criterion of rubric.criteria) {
    for (const anchor of criterion.evidence_anchors) {
      if (!task.snapshot_paths.includes(anchor.path)) {
        throw new Error(`semantic rubric anchor outside task snapshot: ${anchor.path}`);
      }
    }
  }
  const acceptance = task.acceptance || {};
  if (acceptance.min_findings > rubric.criteria.length || acceptance.max_findings < rubric.criteria.length) {
    throw new Error('semantic rubric criteria must fit task finding bounds');
  }
  return rubric;
}

function anchorMatched(evidence, anchor) {
  return evidence?.kind === 'repo_excerpt_v1'
    && evidence.path === anchor.path
    && Number.isInteger(evidence.line_start)
    && Number.isInteger(evidence.line_end)
    && evidence.line_start <= anchor.line
    && evidence.line_end >= anchor.line
    && evidence.line_end - evidence.line_start + 1 <= anchor.max_span;
}

function evaluateSemanticRubricV1({ output, rubric }) {
  const counts = new Map();
  for (const finding of output.findings || []) counts.set(finding.finding_id, (counts.get(finding.finding_id) || 0) + 1);
  const duplicateIds = [...counts.entries()].filter(([, count]) => count !== 1).map(([findingId]) => findingId);
  const candidateErrors = (criterion, finding) => {
    const errors = [];
    if (finding.disposition !== criterion.expected_disposition) {
      errors.push(`disposition ${finding.disposition} does not match expected ${criterion.expected_disposition}`);
    }
    const claim = finding.claim.toLowerCase();
    for (const group of criterion.claim_term_groups) {
      if (!group.some(term => claim.includes(term.toLowerCase()))) {
        errors.push(`claim misses term group ${group.join('|')}`);
      }
    }
    for (const anchor of criterion.evidence_anchors) {
      if (!finding.evidence.some(evidence => anchorMatched(evidence, anchor))) {
        errors.push(`missing bounded anchor ${anchor.path}:${anchor.line}`);
      }
    }
    return errors;
  };

  const adjacency = duplicateIds.length
    ? rubric.criteria.map(() => [])
    : rubric.criteria.map(criterion => output.findings
      .map((finding, index) => ({ index, errors: candidateErrors(criterion, finding) }))
      .filter(candidate => candidate.errors.length === 0)
      .map(candidate => candidate.index));
  const findingMatches = Array(output.findings.length).fill(-1);
  function assign(criterionIndex, seen) {
    for (const findingIndex of adjacency[criterionIndex]) {
      if (seen.has(findingIndex)) continue;
      seen.add(findingIndex);
      if (findingMatches[findingIndex] === -1 || assign(findingMatches[findingIndex], seen)) {
        findingMatches[findingIndex] = criterionIndex;
        return true;
      }
    }
    return false;
  }
  for (let index = 0; index < rubric.criteria.length; index += 1) assign(index, new Set());
  const criterionMatches = new Map();
  findingMatches.forEach((criterionIndex, findingIndex) => {
    if (criterionIndex >= 0) criterionMatches.set(criterionIndex, findingIndex);
  });
  const criteria = rubric.criteria.map((criterion, index) => {
    const findingIndex = criterionMatches.get(index);
    const diagnosticFinding = output.findings[index] || output.findings[0];
    const errors = findingIndex === undefined
      ? duplicateIds.length
        ? [`duplicate finding IDs prevent semantic matching: ${duplicateIds.join(', ')}`]
        : diagnosticFinding
          ? candidateErrors(criterion, diagnosticFinding)
          : ['no returned finding can match criterion']
      : [];
    return {
      criterion_id: criterion.criterion_id,
      matched_finding_id: findingIndex === undefined ? null : output.findings[findingIndex].finding_id,
      passed: findingIndex !== undefined,
      errors,
    };
  });
  const criteriaPassed = criteria.filter(criterion => criterion.passed).length;
  const accuracyScore = criteriaPassed / rubric.criteria.length;
  return {
    rubric_id: rubric.rubric_id,
    evaluator_version: rubric.evaluator_version,
    minimum_accuracy: rubric.minimum_accuracy,
    criteria_passed: criteriaPassed,
    criteria_total: rubric.criteria.length,
    accuracy_score: accuracyScore,
    accepted: accuracyScore >= rubric.minimum_accuracy,
    criteria,
  };
}

function v2AnchorMatched(evidence, anchor) {
  return evidence?.kind === 'repo_excerpt_v1'
    && evidence.path === anchor.path
    && Number.isInteger(evidence.line_start)
    && Number.isInteger(evidence.line_end)
    && evidence.line_start <= anchor.line
    && evidence.line_end >= anchor.line;
}

function emptyV2Result(rubric, verdictDisposition, witnessVerification) {
  return {
    rubric_id: rubric.rubric_id,
    evaluator_version: rubric.evaluator_version,
    minimum_accuracy: rubric.minimum_accuracy,
    criteria_passed: 0,
    criteria_total: rubric.criteria.length,
    atomic_properties_passed: 0,
    atomic_properties_total: rubric.criteria.reduce((total, criterion) => total + criterion.properties.length, 0),
    accuracy_score: null,
    accepted: false,
    verdict_disposition: verdictDisposition,
    historical_score_mutated: false,
    criteria: [],
    unlisted_findings: [],
    witness_verification: witnessVerification,
  };
}

function compareCandidates(left, right) {
  for (const key of ['matched_count', 'semantic_count', 'provenance_count', 'disposition_count']) {
    if (left[key] !== right[key]) return right[key] - left[key];
  }
  return left.finding_index - right.finding_index;
}

function witnessVerificationComplete(rubric, witnessVerification) {
  if (witnessVerification?.executed !== true || witnessVerification.pass !== true) return false;
  if (!Array.isArray(witnessVerification.results) || witnessVerification.results.length !== rubric.witnesses.length) return false;
  const expected = new Map(rubric.witnesses.map(witness => [witness.witness_id, witness.kind]));
  const seen = new Set();
  for (const result of witnessVerification.results) {
    if (seen.has(result.witness_id) || expected.get(result.witness_id) !== result.kind || result.passed !== true) return false;
    seen.add(result.witness_id);
  }
  return seen.size === expected.size;
}

function evaluateSemanticRubricV2({
  output,
  rubric,
  witnessVerification = verifySemanticWitnesses({ rubric }),
  evidenceVerification = { executed: true, passed: true },
}) {
  if (evidenceVerification.executed === null || evidenceVerification.executed === undefined) {
    return emptyV2Result(rubric, 'no_verdict', witnessVerification);
  }
  if (evidenceVerification.executed === false) {
    return emptyV2Result(rubric, 'infra_excluded', witnessVerification);
  }
  if (evidenceVerification.passed !== true) {
    return emptyV2Result(rubric, 'valid_candidate_failure', witnessVerification);
  }
  if (!witnessVerificationComplete(rubric, witnessVerification)) {
    return emptyV2Result(rubric, 'infra_excluded', witnessVerification);
  }

  const findings = output.findings || [];
  const counts = new Map();
  for (const finding of findings) counts.set(finding.finding_id, (counts.get(finding.finding_id) || 0) + 1);
  const duplicateIds = [...counts.entries()].filter(([, count]) => count !== 1).map(([findingId]) => findingId);
  const passedWitnesses = new Set(witnessVerification.results
    .filter(result => result.passed)
    .map(result => result.witness_id));
  const creditedFindingIndexes = new Set();

  const criteria = rubric.criteria.map(criterion => {
    const candidates = findings.map((finding, findingIndex) => {
      const claimHash = sha256(finding.claim);
      const semanticProperties = duplicateIds.length ? [] : criterion.properties.filter(property => (
        property.accepted_claim_sha256.includes(claimHash)
        && property.witness_ids.every(witnessId => passedWitnesses.has(witnessId))
      ));
      const matchedAnchors = criterion.evidence_anchors.filter(anchor => (
        finding.evidence.some(evidence => v2AnchorMatched(evidence, anchor))
      ));
      const dispositionMatches = finding.disposition === criterion.expected_disposition;
      const provenanceMatches = matchedAnchors.length > 0;
      const matchedProperties = dispositionMatches && provenanceMatches ? semanticProperties : [];
      return {
        finding,
        finding_index: findingIndex,
        matched_properties: matchedProperties,
        semantic_properties: semanticProperties,
        matched_anchors: matchedAnchors,
        disposition_matches: dispositionMatches,
        matched_count: matchedProperties.length,
        semantic_count: semanticProperties.length,
        provenance_count: matchedAnchors.length,
        disposition_count: dispositionMatches ? 1 : 0,
      };
    }).sort(compareCandidates);
    const closest = candidates[0] || null;
    const matchedPropertyIds = closest?.matched_properties.map(property => property.property_id) || [];
    if (matchedPropertyIds.length) creditedFindingIndexes.add(closest.finding_index);
    const coverageLevel = matchedPropertyIds.length === 0
      ? 'none'
      : matchedPropertyIds.length === criterion.properties.length ? 'full' : 'partial';
    const errors = [];
    if (duplicateIds.length) {
      errors.push(`duplicate finding IDs prevent semantic adjudication: ${duplicateIds.join(', ')}`);
    } else if (!closest) {
      errors.push('no returned finding can be adjudicated');
    } else {
      if (!closest.disposition_matches) {
        errors.push(`disposition ${closest.finding.disposition} does not match expected ${criterion.expected_disposition}`);
      }
      if (closest.matched_anchors.length === 0) errors.push('no criterion provenance anchor is cited');
      for (const property of criterion.properties) {
        if (!matchedPropertyIds.includes(property.property_id)) {
          errors.push(`missing atomic property ${property.property_id}: ${property.description}`);
        }
      }
    }
    return {
      criterion_id: criterion.criterion_id,
      matched_finding_id: coverageLevel === 'full' ? closest.finding.finding_id : null,
      closest_finding_id: closest?.finding.finding_id || null,
      coverage_level: coverageLevel,
      properties_passed: matchedPropertyIds.length,
      properties_total: criterion.properties.length,
      matched_property_ids: matchedPropertyIds,
      provenance_anchors_matched: closest?.matched_anchors.length || 0,
      passed: coverageLevel === 'full',
      errors,
    };
  });
  const atomicPropertiesPassed = criteria.reduce((total, criterion) => total + criterion.properties_passed, 0);
  const atomicPropertiesTotal = criteria.reduce((total, criterion) => total + criterion.properties_total, 0);
  const accuracyScore = atomicPropertiesPassed / atomicPropertiesTotal;
  const accepted = accuracyScore >= rubric.minimum_accuracy;
  return {
    rubric_id: rubric.rubric_id,
    evaluator_version: rubric.evaluator_version,
    minimum_accuracy: rubric.minimum_accuracy,
    criteria_passed: criteria.filter(criterion => criterion.passed).length,
    criteria_total: criteria.length,
    atomic_properties_passed: atomicPropertiesPassed,
    atomic_properties_total: atomicPropertiesTotal,
    accuracy_score: accuracyScore,
    accepted,
    verdict_disposition: accepted ? 'accepted' : 'valid_candidate_failure',
    historical_score_mutated: false,
    criteria,
    unlisted_findings: findings
      .filter((finding, index) => !creditedFindingIndexes.has(index))
      .map(finding => finding.finding_id),
    witness_verification: witnessVerification,
  };
}

export function evaluateSemanticRubric(options) {
  if (options.rubric.schema_version === 2) return evaluateSemanticRubricV2(options);
  return evaluateSemanticRubricV1(options);
}

export { verifySemanticWitnesses };

export async function verifySemanticRubricIsolation({ task, rubric, snapshotManifest, snapshotRoot }) {
  if (!rubric) return { pass: true, errors: [] };
  const errors = [];
  const actualPaths = snapshotManifest.files.map(entry => entry.path).sort();
  const expectedPaths = [...task.snapshot_paths].sort();
  if (canonical(actualPaths) !== canonical(expectedPaths)) errors.push('semantic task snapshot differs from task allowlist');
  if (actualPaths.includes(task.semantic_rubric.ref)) errors.push('semantic rubric entered task snapshot');
  const markers = [rubric.rubric_id, task.semantic_rubric.sha256];
  for (const entry of snapshotManifest.files) {
    const text = await readFile(path.join(snapshotRoot, entry.path), 'utf8');
    if (markers.some(marker => text.includes(marker))) errors.push(`${entry.path}: semantic rubric marker entered snapshot`);
  }
  for (const criterion of rubric.criteria) {
    for (const anchor of criterion.evidence_anchors) {
      const text = await readFile(path.join(snapshotRoot, anchor.path), 'utf8');
      if (anchor.line > text.split(/\r?\n/).length) errors.push(`${criterion.criterion_id}: anchor exceeds snapshot file ${anchor.path}:${anchor.line}`);
    }
  }
  return { pass: errors.length === 0, errors };
}

export function semanticRubricHash(rubric) {
  return sha256(canonical(rubric));
}
