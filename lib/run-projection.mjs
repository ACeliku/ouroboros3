import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { canonical, sha256 } from './canonical.mjs';
import { verifyBoundedRepairSummary } from './bounded-repair.mjs';
import { safeRelativePath } from './context-authority.mjs';
import { verifyDriverExecutionRecord } from './driver-usage.mjs';
import { verifyLedger } from './event-ledger.mjs';
import { verifyExecutionReceipt } from './execution-receipt.mjs';

async function optionalJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; }
}

async function directories(root) {
  try {
    return (await readdir(root, { withFileTypes: true }))
      .filter(entry => entry.isDirectory())
      .sort((left, right) => left.name.localeCompare(right.name));
  } catch {
    return [];
  }
}

function insertPolicy(db, { policyVersionId, kind = 'runtime', definition, createdAt = '1970-01-01T00:00:00.000Z', contentHash = sha256(canonical(definition)) }) {
  db.prepare('INSERT OR IGNORE INTO policy_version VALUES (?, ?, ?, ?, ?)').run(
    policyVersionId,
    kind,
    contentHash,
    canonical(definition),
    createdAt,
  );
}

function eventFor(events, kind, delegationId) {
  return events.find(event => event.event_kind === kind && event.payload?.delegation_id === delegationId);
}

function branchMode(branchRoot) {
  return path.basename(branchRoot);
}

async function loadBranch(branchRoot) {
  const manifest = await optionalJson(path.join(branchRoot, 'context-manifest.json'));
  // External executable tasks have a dedicated pair projection and no atom-backed
  // context row; coercing them into the legacy context schema would invent one.
  if (manifest?.kind === 'e1-020-executable-context-manifest-v1') return null;
  const runtimeRoot = path.join(branchRoot, 'runtime');
  let receiptFile = null;
  try {
    receiptFile = (await readdir(runtimeRoot)).filter(name => name.endsWith('.receipt.json')).sort()[0] || null;
  } catch {}
  if (!receiptFile) return null;
  const receiptPath = path.join(runtimeRoot, receiptFile);
  const receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
  const rawPath = path.join(runtimeRoot, `${receipt.delegation_id}.events.jsonl`);
  let rawBindingValid = false;
  try {
    const raw = await readFile(rawPath);
    rawBindingValid = sha256(raw) === receipt.raw_events.sha256
      && raw.toString('utf8').trimEnd().split('\n').filter(Boolean).length === receipt.raw_events.count;
  } catch {}
  const receiptCheck = verifyExecutionReceipt(receipt);
  const reportedCost = receipt.usage?.monetary_total;
  const rawCosts = receipt.usage?.raw_cost_events;
  const rawCostTotal = Array.isArray(rawCosts) && rawCosts.every(event => Number.isFinite(event.total))
    ? rawCosts.reduce((total, event) => total + event.total, 0)
    : null;
  const monetaryBindingValid = reportedCost === null || reportedCost === undefined
    ? rawCostTotal === null
    : rawCostTotal !== null && Math.abs(reportedCost - rawCostTotal) <= 1e-12;
  return {
    branchRoot,
    mode: branchMode(branchRoot),
    receipt,
    receiptPath,
    receiptAdmitted: receiptCheck.ok && rawBindingValid && monetaryBindingValid,
    receiptErrors: [
      ...receiptCheck.errors,
      ...(rawBindingValid ? [] : ['raw event binding mismatch']),
      ...(monetaryBindingValid ? [] : ['raw monetary cost binding mismatch']),
    ],
    authority: await optionalJson(path.join(branchRoot, 'authority.json')),
    manifest,
    evaluation: await optionalJson(path.join(branchRoot, 'evaluation.json')),
    contractTemplate: await optionalJson(path.join(branchRoot, 'task-contract.json')),
    rendered: await readFile(path.join(branchRoot, 'rendered-context.md')).catch(() => Buffer.from('')),
  };
}

export async function ingestPreservedRuns(dbPath, runsRoot) {
  const db = new DatabaseSync(dbPath);
  const ingested = [];
  try {
    db.exec('BEGIN IMMEDIATE');
    for (const runEntry of await directories(runsRoot)) {
      const runRoot = path.join(runsRoot, runEntry.name);
      const ledger = await verifyLedger(path.join(runRoot, 'events.jsonl'), path.join(runRoot, 'events.jsonl.head.json'));
      const events = (await readFile(path.join(runRoot, 'events.jsonl'), 'utf8')).trimEnd().split('\n').filter(Boolean).map(JSON.parse);
      const report = await optionalJson(path.join(runRoot, 'report.json'));
      const audit = await optionalJson(path.join(runRoot, 'audit.json'));
      const directComparator = await optionalJson(path.join(runRoot, 'direct-comparator.json'));
      const repairSummary = await optionalJson(path.join(runRoot, 'repair-summary.json'));
      const branches = (await Promise.all((await directories(runRoot))
        .map(entry => loadBranch(path.join(runRoot, entry.name)))))
        .filter(Boolean);
      if (report?.final_scout_delegation_id || repairSummary) {
        if (!report?.final_scout_delegation_id || !repairSummary) throw new Error('repair report and summary binding is incomplete');
        if (report.repair_summary_hash !== repairSummary.summary_hash) throw new Error('repair summary hash mismatch');
        const initialBranch = branches.find(branch => branch.mode === 'scout');
        const repairBranch = branches.find(branch => branch.mode === 'scout-repair');
        if (!initialBranch?.evaluation) throw new Error('initial scout evaluation is missing');
        if ((repairSummary.repair_count === 1) !== Boolean(repairBranch)) throw new Error('repair branch count mismatch');
        const repairCheck = verifyBoundedRepairSummary({
          summary: repairSummary,
          repairRoundLimit: initialBranch.contractTemplate?.repair_round_limit,
          initialDelegationId: initialBranch.receipt.delegation_id,
          initialEvaluation: initialBranch.evaluation,
          attempt: repairBranch ? {
            round: 1,
            delegation_id: repairBranch.receipt.delegation_id,
            receipt_hash: repairBranch.receipt.receipt_hash,
            evaluation: repairBranch.evaluation,
          } : null,
        });
        if (repairCheck.errors.length) throw new Error(repairCheck.errors.join('; '));
        if (report.final_scout_delegation_id !== repairSummary.final_delegation_id) throw new Error('final scout delegation mismatch');
      }

      for (const event of events) {
        insertPolicy(db, {
          policyVersionId: event.policy_version,
          kind: 'runtime',
          definition: { policy_id: event.policy_version, source: 'preserved-run-ledger' },
        });
      }
      insertPolicy(db, {
        policyVersionId: 'provider-reported-usd-v1',
        kind: 'rate',
        definition: { policy_id: 'provider-reported-usd-v1', source: 'preserved-run-ledger' },
      });
      for (const branch of branches) {
        if (branch.manifest) {
          insertPolicy(db, {
            policyVersionId: branch.manifest.policy_version,
            kind: 'context',
            definition: { policy_id: branch.manifest.policy_version, source: 'preserved-manifest' },
          });
        }
      }

      const last = events.at(-1);
      const acceptedBranches = branches.filter(branch => branch.receiptAdmitted && branch.evaluation?.accepted === true);
      const driverExecutionUsage = (directComparator?.driver_executions || []).map(record => record.usage || {});
      const knownCosts = [
        ...branches.map(branch => branch.receipt.usage?.monetary_total),
        ...driverExecutionUsage.map(usage => usage.monetary_total),
      ].filter(Number.isFinite);
      const measuredModelComponents = branches.length + driverExecutionUsage.length;
      const totalMonetaryCost = knownCosts.length === measuredModelComponents && measuredModelComponents > 0
        ? knownCosts.reduce((total, cost) => total + cost, 0)
        : null;
      const pairedDirectAccepted = directComparator ? directComparator.evaluation?.accepted === true : true;
      const pairedReviewAccepted = directComparator?.driver_review ? directComparator.driver_review.accepted === true : true;
      const finalScoutBranch = report?.final_scout_delegation_id
        ? branches.find(branch => branch.receipt.delegation_id === report.final_scout_delegation_id)
        : null;
      if (report?.final_scout_delegation_id && !finalScoutBranch) throw new Error('final scout delegation is missing');
      const runAccepted = finalScoutBranch
        ? finalScoutBranch.receiptAdmitted && finalScoutBranch.evaluation?.accepted === true && pairedDirectAccepted && pairedReviewAccepted
        : branches.length > 0
          ? acceptedBranches.length === branches.length && pairedDirectAccepted && pairedReviewAccepted
          : null;
      const accuracyValues = finalScoutBranch
        ? [report?.branch_metrics?.[finalScoutBranch.mode]?.accuracy ?? 0]
        : report?.branch_metrics
          ? Object.values(report.branch_metrics).map(metric => metric.accuracy ?? 0)
          : [];
      if (directComparator?.evaluation?.accuracy_score !== undefined) accuracyValues.push(directComparator.evaluation.accuracy_score ?? 0);
      db.prepare('INSERT INTO run VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        runEntry.name,
        null,
        events[0]?.repository_commit || report?.repository_commit || null,
        sha256(canonical({ runtime: report?.runtime || 'unknown', repository_commit: events[0]?.repository_commit || null })),
        events[0]?.timestamp,
        last?.timestamp || null,
        last?.event_kind === 'run_finished' ? 'completed' : 'aborted',
        accuracyValues.length ? Math.min(...accuracyValues) : null,
        runAccepted === null ? null : Number(runAccepted),
        totalMonetaryCost === null ? 'unknown' : 'partial',
        totalMonetaryCost,
        totalMonetaryCost === null ? null : branches.find(branch => branch.receipt.usage?.currency)?.receipt.usage.currency || null,
        canonical({ ledger_sha256: ledger.ledger_sha256, ledger_tail_hash: ledger.tail_hash, audit_status: audit?.status || null, audit_errors: audit?.errors || [] }),
      );

      const insertEvent = db.prepare('INSERT INTO gate_event VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      for (const event of events) {
        insertEvent.run(event.event_id, event.run_id, event.ledger_offset, event.parent_event_id, event.gate_type, event.event_kind, event.timestamp, event.repository_commit, event.state_ref?.ledger_offset ?? -1, event.state_ref?.event_hash ?? null, event.policy_version, canonical(event.payload || {}), event.previous_event_hash, event.event_hash);
        if (event.event_kind === 'decision_recorded') {
          db.prepare('INSERT INTO decision VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
            `${event.event_id}-decision`, event.event_id, event.payload.selected_action,
            null, null, null, event.payload.human_correction ? 'edited' : null,
            event.payload.human_correction?.category || null, event.payload.selected_reason || null, null,
          );
          const candidates = event.payload.candidates || event.payload.available_actions || [];
          for (const [ordinal, candidate] of candidates.entries()) {
            db.prepare('INSERT INTO decision_candidate VALUES (?, ?, ?, ?, ?, ?)').run(`${event.event_id}-decision`, `${event.event_id}-candidate-${ordinal}`, canonical({ action: candidate }), ordinal, Number(candidate === event.payload.selected_action), null);
          }
        }
      }

      for (const branch of branches) {
        const { receipt, manifest, evaluation, authority } = branch;
        if (!manifest) throw new Error(`${receipt.delegation_id}: context manifest missing`);
        if (branch.contractTemplate) {
          const contractHash = sha256(canonical(branch.contractTemplate));
          if (manifest.task_contract_hash !== contractHash || receipt.contract_hash !== contractHash) {
            throw new Error(`${receipt.delegation_id}: task contract hash mismatch`);
          }
          insertPolicy(db, {
            policyVersionId: contractHash,
            kind: 'contract',
            definition: branch.contractTemplate,
            createdAt: branch.contractTemplate.registered_at || manifest.created_at,
            contentHash: contractHash,
          });
        }
        const contextEvent = events.find(event => event.event_id === manifest.gate_event_id);
        const startEvent = eventFor(events, 'delegation_started', receipt.delegation_id);
        const usageEvent = eventFor(events, 'model_usage_recorded', receipt.delegation_id);
        const finishEvent = eventFor(events, 'delegation_finished', receipt.delegation_id);
        const evaluationEvent = eventFor(events, 'evaluation_recorded', receipt.delegation_id);
        if (!contextEvent || !startEvent || !usageEvent || !evaluationEvent) throw new Error(`${receipt.delegation_id}: required ledger event missing`);

        const renderedArtifactId = manifest.rendered_artifact_id;
        db.prepare('INSERT INTO artifact VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          renderedArtifactId, 'rendered_context', path.relative(runsRoot, path.join(branch.branchRoot, 'rendered-context.md')).replaceAll('\\', '/'),
          sha256(branch.rendered), sha256(branch.rendered), 'valid', branch.rendered.length, events[0]?.repository_commit || null, '{}',
        );
        db.prepare('INSERT INTO context_manifest VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          manifest.context_manifest_id, runEntry.name, manifest.gate_event_id, manifest.task_atom_id,
          manifest.task_contract_hash, manifest.worker.worker_id, manifest.worker.provider, manifest.worker.model,
          manifest.token_budget, manifest.token_count, manifest.tokenizer.name, manifest.tokenizer.version,
          manifest.policy_version, manifest.state_ref.ledger_offset, manifest.state_ref.event_hash,
          renderedArtifactId, manifest.context_hash, canonical(manifest.exclusions || []), manifest.created_at,
        );
        for (const [ordinal, item] of (manifest.items || []).entries()) {
          const exists = db.prepare('SELECT 1 FROM atom WHERE atom_id = ?').get(item.atom_id);
          if (!exists) continue;
          db.prepare('INSERT INTO context_item VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
            manifest.context_manifest_id, item.atom_id, item.content_hash, item.ordinal ?? ordinal,
            item.selection_reason || 'preserved-manifest', item.token_count || 0, item.supports_atom_id || null,
            canonical(item.hydrated_artifacts || []),
          );
        }

        const resultArtifactId = `${receipt.delegation_id}-result`;
        db.prepare('INSERT INTO artifact VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          resultArtifactId, 'worker_result', path.relative(runsRoot, branch.receiptPath).replaceAll('\\', '/'),
          receipt.result.hash, receipt.result.hash, 'valid', receipt.result.bytes, events[0]?.repository_commit || null,
          canonical({ receipt_hash: receipt.receipt_hash, receipt_admitted: branch.receiptAdmitted }),
        );
        db.prepare('INSERT INTO delegation VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          receipt.delegation_id, runEntry.name, startEvent.event_id, manifest.context_manifest_id,
          receipt.route.profile, receipt.contract_hash, canonical(authority || {}), receipt.runtime.name, receipt.runtime.version,
          branch.receiptAdmitted ? 'completed' : 'failed', resultArtifactId, receipt.result.hash,
          receipt.lifecycle.started_at, receipt.lifecycle.finished_at,
        );

        const requestId = `${receipt.delegation_id}-request`;
        db.prepare('INSERT INTO model_request VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          requestId, runEntry.name, usageEvent.event_id, receipt.delegation_id, null,
          receipt.route.provider, receipt.route.model, receipt.route.model_config_hash,
          sha256(canonical({ contract_hash: receipt.contract_hash, context_hash: receipt.context_hash })),
          receipt.result.hash, receipt.lifecycle.started_at, receipt.lifecycle.finished_at,
          branch.receiptAdmitted ? 'completed' : 'failed',
        );
        const usage = receipt.usage || {};
        db.prepare('INSERT INTO resource_usage VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          `${receipt.delegation_id}-usage`, runEntry.name, usageEvent.event_id, requestId,
          receipt.route.profile === 'phoenix_scout' ? 'scout' : receipt.route.profile === 'driver' ? 'driver' : 'worker', receipt.route.provider, receipt.route.model,
          usage.input ?? null, usage.cache_read ?? null,
          Number.isFinite(usage.input) && Number.isFinite(usage.cache_read) ? Math.max(0, usage.input - usage.cache_read) : null,
          usage.output ?? null, usage.reasoning ?? null, receipt.tool_calls?.length ?? null,
          receipt.lifecycle.started_at && receipt.lifecycle.finished_at ? Date.parse(receipt.lifecycle.finished_at) - Date.parse(receipt.lifecycle.started_at) : null,
          usage.monetary_total ?? null, usage.currency ?? null, null, null, 'provider-reported-usd-v1',
          usageEvent.event_id,
          canonical({ ...usage, receipt_hash: receipt.receipt_hash, receipt_admitted: branch.receiptAdmitted, receipt_errors: branch.receiptErrors }),
        );

        db.prepare('INSERT INTO evaluation VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          `${receipt.delegation_id}-evaluation`, runEntry.name, evaluationEvent.event_id, receipt.delegation_id,
          evaluation?.kind || 'controller-evaluation', evaluation?.evaluator_version || 'unknown',
          Number(evaluation?.contract_complete === true), Number(evaluation?.schema_valid === true),
          Number(evaluation?.verifier_passed === true), Number(evaluation?.repair_required === true),
          Number(evaluation?.accepted === true), report?.branch_metrics?.[branch.mode]?.accuracy ?? null,
          null, canonical({
            ...evaluation,
            receipt_admitted: branch.receiptAdmitted,
            final_disposition: report?.final_scout_delegation_id
              ? receipt.delegation_id === report.final_scout_delegation_id
              : branches.length === 1,
          }), null,
          finishEvent?.timestamp || evaluationEvent.timestamp,
        );
      }

      if (directComparator) {
        const pairedBranch = branches.find(branch => branch.mode === directComparator.paired_branch);
        if (!pairedBranch) throw new Error('direct comparator paired branch missing');
        const runCommit = events[0]?.repository_commit || report?.repository_commit || null;
        if (directComparator.repository_commit !== runCommit) throw new Error('direct comparator repository commit mismatch');
        if (directComparator.task_hash !== report?.task_hash) throw new Error('direct comparator task hash mismatch');
        if (directComparator.snapshot_hash !== report?.snapshot_hash) throw new Error('direct comparator snapshot hash mismatch');
        if (directComparator.contract_hash !== pairedBranch.receipt.contract_hash) throw new Error('direct comparator contract hash mismatch');
        if (directComparator.task_id !== pairedBranch.manifest?.task_atom_id) throw new Error('direct comparator task id mismatch');
        if (directComparator.evaluator_kind !== pairedBranch.evaluation?.kind
          || directComparator.evaluator_version !== pairedBranch.evaluation?.evaluator_version) {
          throw new Error('direct comparator evaluator mismatch');
        }
        const evaluationEvent = events.find(event => event.event_id === directComparator.evaluation_event_id);
        const usageEvent = events.find(event => event.event_id === directComparator.usage_event_id);
        if (!evaluationEvent || !usageEvent) throw new Error('direct comparator ledger event missing');
        const usage = directComparator.usage || {};
        const insertUsage = db.prepare('INSERT INTO resource_usage VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        insertUsage.run(
          `${directComparator.comparator_id}-driver-usage`, runEntry.name, usageEvent.event_id, null,
          'driver', null, null, usage.input_tokens ?? null, usage.cached_input_tokens ?? null,
          Number.isFinite(usage.input_tokens) && Number.isFinite(usage.cached_input_tokens)
            ? Math.max(0, usage.input_tokens - usage.cached_input_tokens) : null,
          usage.output_tokens ?? null, usage.reasoning_tokens ?? null, usage.tool_call_count ?? null,
          usage.latency_ms ?? null, usage.monetary_estimate ?? null, usage.currency ?? null,
          null, null, null, usageEvent.event_id,
          canonical({ source: 'controller-direct-comparator', task_hash: directComparator.task_hash, snapshot_hash: directComparator.snapshot_hash }),
        );
        for (const record of directComparator.driver_executions || []) {
          if (record.bindings?.task_hash !== directComparator.task_hash
            || record.bindings?.snapshot_hash !== directComparator.snapshot_hash
            || record.bindings?.paired_contract_hash !== directComparator.contract_hash
            || record.bindings?.evaluator_kind !== directComparator.evaluator_kind
            || record.bindings?.evaluator_version !== directComparator.evaluator_version) {
            throw new Error(`${record.execution_id}: Driver paired binding mismatch`);
          }
          const receiptRef = safeRelativePath(record.receipt_artifact_ref);
          const rawEventsRef = safeRelativePath(record.raw_events_artifact_ref);
          const driverReceipt = JSON.parse(await readFile(path.join(runRoot, receiptRef), 'utf8'));
          const rawEventBytes = await readFile(path.join(runRoot, rawEventsRef));
          const driverUsageEvent = events.find(event => event.event_id === record.usage_event_id);
          const expectedReceipt = {
            delegation_id: record.execution_id,
            profile: 'driver',
            provider: record.route?.provider,
            model: record.route?.model,
            thinking: record.route?.thinking,
            contract_hash: record.execution_contract_hash,
          };
          const driverCheck = verifyDriverExecutionRecord({
            record, receipt: driverReceipt, rawEventBytes, expectedReceipt, usageEvent: driverUsageEvent,
          });
          if (driverCheck.errors.length) throw new Error(`${record.execution_id}: ${driverCheck.errors.join('; ')}`);
          const requestId = `${record.execution_id}-request`;
          db.prepare('INSERT INTO model_request VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
            requestId, runEntry.name, driverUsageEvent.event_id, null, null,
            driverReceipt.route.provider, driverReceipt.route.model, driverReceipt.route.model_config_hash,
            sha256(canonical({ contract_hash: driverReceipt.contract_hash, context_hash: driverReceipt.context_hash })),
            driverReceipt.result.hash, driverReceipt.lifecycle.started_at, driverReceipt.lifecycle.finished_at, 'completed',
          );
          const driverUsage = driverReceipt.usage;
          insertUsage.run(
            `${record.execution_id}-usage`, runEntry.name, driverUsageEvent.event_id, requestId,
            'driver', driverReceipt.route.provider, driverReceipt.route.model,
            driverUsage.input, driverUsage.cache_read,
            Math.max(0, driverUsage.input - driverUsage.cache_read),
            driverUsage.output, driverUsage.reasoning, driverReceipt.tool_calls.length,
            Date.parse(driverReceipt.lifecycle.finished_at) - Date.parse(driverReceipt.lifecycle.started_at),
            driverUsage.monetary_total, driverUsage.currency,
            null, null, 'provider-reported-usd-v1', driverUsageEvent.event_id,
            canonical({
              ...driverUsage,
              source: 'controller-driver-execution',
              paired_branch: record.paired_branch,
              stage: record.stage,
              receipt_hash: driverReceipt.receipt_hash,
              receipt_admitted: driverCheck.receipt_admitted,
              receipt_errors: driverCheck.errors,
              raw_events_hash: driverReceipt.raw_events.sha256,
            }),
          );
        }
        insertUsage.run(
          `${directComparator.comparator_id}-human-usage`, runEntry.name, usageEvent.event_id, null,
          'human', null, null, null, null, null, null, null, null, null, null, null,
          null, usage.human_seconds ?? null, null, usageEvent.event_id,
          canonical({ source: 'controller-direct-comparator', task_hash: directComparator.task_hash, snapshot_hash: directComparator.snapshot_hash }),
        );
        const evaluation = directComparator.evaluation || {};
        db.prepare('INSERT INTO evaluation VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          `${directComparator.comparator_id}-evaluation`, runEntry.name, evaluationEvent.event_id, null,
          directComparator.evaluator_kind, directComparator.evaluator_version,
          Number(evaluation.contract_complete === true), Number(evaluation.schema_valid === true),
          Number(evaluation.verifier_passed === true), Number(evaluation.repair_required === true),
          Number(evaluation.accepted === true), evaluation.accuracy_score ?? null,
          evaluation.goal_progress ?? null,
          canonical({ ...evaluation, comparator_id: directComparator.comparator_id, paired_delegation_id: pairedBranch.receipt.delegation_id, task_hash: directComparator.task_hash, snapshot_hash: directComparator.snapshot_hash, contract_hash: directComparator.contract_hash }),
          null, evaluationEvent.timestamp,
        );
      }
      ingested.push({ run_id: runEntry.name, events: events.length, branches: branches.length, ledger_sha256: ledger.ledger_sha256 });
    }
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    throw error;
  } finally {
    db.close();
  }
  return ingested;
}

export function queryPairedComparisons(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return db.prepare(`
      SELECT e.run_id,
             CASE
               WHEN MAX(CASE WHEN e.delegation_id IS NOT NULL AND json_extract(e.result_json, '$.final_disposition') = 1 THEN 1 ELSE 0 END) = 1
               THEN MAX(CASE WHEN e.delegation_id IS NOT NULL AND json_extract(e.result_json, '$.final_disposition') = 1 THEN e.accepted END)
               ELSE MAX(CASE WHEN e.delegation_id IS NOT NULL THEN e.accepted END)
             END AS delegated_accepted,
             MAX(CASE WHEN e.delegation_id IS NULL THEN e.accepted END) AS direct_accepted,
             CASE
               WHEN MAX(CASE WHEN e.delegation_id IS NOT NULL AND json_extract(e.result_json, '$.final_disposition') = 1 THEN 1 ELSE 0 END) = 1
               THEN MAX(CASE WHEN e.delegation_id IS NOT NULL AND json_extract(e.result_json, '$.final_disposition') = 1 THEN e.accuracy_score END)
               ELSE MAX(CASE WHEN e.delegation_id IS NOT NULL THEN e.accuracy_score END)
             END AS delegated_accuracy,
             MAX(CASE WHEN e.delegation_id IS NULL THEN e.accuracy_score END) AS direct_accuracy,
             (SELECT SUM(ru.monetary_estimate)
                FROM resource_usage ru
               WHERE ru.run_id = e.run_id
                 AND (ru.component_type IN ('scout', 'worker')
                   OR (ru.component_type = 'driver' AND json_extract(ru.raw_usage_json, '$.paired_branch') = 'delegated'))
             ) AS delegated_known_cost,
             (SELECT SUM(ru.monetary_estimate)
                FROM resource_usage ru
               WHERE ru.run_id = e.run_id AND ru.component_type = 'driver'
                 AND json_extract(ru.raw_usage_json, '$.paired_branch') = 'direct'
             ) AS direct_known_cost,
             (SELECT MAX(ru.human_seconds) FROM resource_usage ru WHERE ru.run_id = e.run_id AND ru.component_type = 'human') AS direct_human_seconds,
             (SELECT SUM(ru.monetary_estimate)
                FROM resource_usage ru
               WHERE ru.run_id = e.run_id AND ru.component_type = 'driver'
                 AND json_extract(ru.raw_usage_json, '$.paired_branch') = 'delegated'
             ) AS delegated_driver_known_cost,
             (SELECT SUM(ru.monetary_estimate)
                FROM resource_usage ru
               WHERE ru.run_id = e.run_id AND ru.component_type = 'driver'
                 AND json_extract(ru.raw_usage_json, '$.paired_branch') = 'direct'
             ) AS direct_driver_known_cost,
             CASE
               WHEN (SELECT COUNT(*) FROM resource_usage ru WHERE ru.run_id = e.run_id AND ru.component_type = 'driver' AND json_extract(ru.raw_usage_json, '$.paired_branch') = 'direct') > 0
                AND (SELECT COUNT(*) FROM resource_usage ru WHERE ru.run_id = e.run_id AND ru.component_type = 'driver' AND json_extract(ru.raw_usage_json, '$.paired_branch') = 'delegated') > 0
                AND (SELECT COUNT(*) FROM resource_usage ru WHERE ru.run_id = e.run_id AND ru.component_type = 'driver' AND json_extract(ru.raw_usage_json, '$.paired_branch') IN ('direct', 'delegated') AND (ru.monetary_estimate IS NULL OR json_extract(ru.raw_usage_json, '$.monetary_status') <> 'complete')) = 0
               THEN 'complete'
               WHEN (SELECT COUNT(*) FROM resource_usage ru WHERE ru.run_id = e.run_id AND ru.component_type = 'driver' AND json_extract(ru.raw_usage_json, '$.paired_branch') IN ('direct', 'delegated')) > 0
               THEN 'partial'
               ELSE 'unknown'
             END AS driver_cost_status
      FROM evaluation e
      GROUP BY e.run_id
      HAVING COUNT(DISTINCT CASE WHEN e.delegation_id IS NULL THEN e.evaluation_id END) > 0
         AND COUNT(DISTINCT CASE WHEN e.delegation_id IS NOT NULL THEN e.evaluation_id END) > 0
      ORDER BY e.run_id
    `).all().map(row => ({ ...row }));
  } finally {
    db.close();
  }
}

export function queryRunReconciliation(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return db.prepare(`
      SELECT ru.run_id,
             mr.delegation_id,
             ru.monetary_estimate AS receipt_total,
             CASE
               WHEN ru.monetary_estimate IS NULL THEN NULL
               ELSE SUM(CAST(json_extract(cost.value, '$.total') AS REAL))
             END AS raw_cost_total,
             json_extract(ru.raw_usage_json, '$.receipt_admitted') AS receipt_admitted
      FROM resource_usage ru
      JOIN model_request mr ON mr.model_request_id = ru.model_request_id
      LEFT JOIN json_each(ru.raw_usage_json, '$.raw_cost_events') cost
      GROUP BY ru.resource_usage_id
      ORDER BY ru.run_id, mr.delegation_id
    `).all().map(row => ({ ...row }));
  } finally {
    db.close();
  }
}
