PRAGMA foreign_keys = ON;

CREATE TABLE policy_version (
  policy_version_id TEXT PRIMARY KEY,
  policy_kind TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK(length(content_hash) = 64),
  definition_json TEXT NOT NULL CHECK(json_valid(definition_json)),
  created_at TEXT NOT NULL
);

CREATE TABLE knowledge_packet (
  kp_id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'complete', 'superseded')),
  path TEXT NOT NULL UNIQUE,
  content_hash TEXT NOT NULL CHECK(length(content_hash) = 64),
  source_commit TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE artifact (
  artifact_id TEXT PRIMARY KEY,
  artifact_kind TEXT NOT NULL,
  uri TEXT NOT NULL,
  declared_sha256 TEXT NOT NULL CHECK(length(declared_sha256) = 64),
  observed_sha256 TEXT CHECK(observed_sha256 IS NULL OR length(observed_sha256) = 64),
  integrity_status TEXT NOT NULL CHECK(integrity_status IN ('valid', 'changed', 'missing', 'unchecked')),
  byte_count INTEGER CHECK(byte_count IS NULL OR byte_count >= 0),
  repository_commit TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata_json))
);

CREATE TABLE atom (
  atom_id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL,
  logical_key TEXT NOT NULL,
  atom_type TEXT NOT NULL,
  kp_id TEXT NOT NULL REFERENCES knowledge_packet(kp_id),
  summary TEXT NOT NULL,
  body TEXT,
  declared_status TEXT NOT NULL,
  confidence REAL CHECK(confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  source_commit TEXT,
  content_hash TEXT NOT NULL CHECK(length(content_hash) = 64),
  provenance_json TEXT NOT NULL CHECK(json_valid(provenance_json)),
  details_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(details_json)),
  validity_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(validity_json)),
  created_at TEXT NOT NULL,
  UNIQUE(logical_key, content_hash)
);

CREATE TABLE atom_relation (
  source_atom_id TEXT NOT NULL REFERENCES atom(atom_id),
  relation_type TEXT NOT NULL CHECK(relation_type IN (
    'supports', 'contradicts', 'depends_on', 'supersedes', 'derived_from',
    'evaluates', 'part_of', 'produced_by', 'selected_for', 'invalidated_by'
  )),
  target_atom_id TEXT NOT NULL REFERENCES atom(atom_id),
  source_event_id TEXT,
  PRIMARY KEY(source_atom_id, relation_type, target_atom_id)
);

CREATE TABLE atom_artifact (
  atom_id TEXT NOT NULL REFERENCES atom(atom_id),
  artifact_id TEXT NOT NULL REFERENCES artifact(artifact_id),
  role TEXT NOT NULL CHECK(role IN ('source', 'direct_evidence', 'supporting', 'output', 'verifier')),
  locator TEXT,
  PRIMARY KEY(atom_id, artifact_id, role)
);

CREATE TABLE run (
  run_id TEXT PRIMARY KEY,
  task_atom_id TEXT REFERENCES atom(atom_id),
  repository_commit TEXT,
  environment_hash TEXT NOT NULL CHECK(length(environment_hash) = 64),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL CHECK(status IN ('running', 'completed', 'failed', 'aborted')),
  final_accuracy REAL CHECK(final_accuracy IS NULL OR (final_accuracy >= 0 AND final_accuracy <= 1)),
  final_acceptance INTEGER CHECK(final_acceptance IS NULL OR final_acceptance IN (0, 1)),
  total_cost_status TEXT NOT NULL CHECK(total_cost_status IN ('unknown', 'partial', 'complete')),
  total_monetary_cost REAL CHECK(total_monetary_cost IS NULL OR total_monetary_cost >= 0),
  currency TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata_json))
);

CREATE TABLE gate_event (
  event_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(run_id),
  ledger_offset INTEGER NOT NULL,
  parent_event_id TEXT REFERENCES gate_event(event_id),
  gate_type TEXT NOT NULL,
  event_kind TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  repository_commit TEXT,
  state_offset INTEGER NOT NULL,
  state_event_hash TEXT,
  policy_version_id TEXT NOT NULL REFERENCES policy_version(policy_version_id),
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
  previous_event_hash TEXT,
  event_hash TEXT NOT NULL UNIQUE CHECK(length(event_hash) = 64),
  UNIQUE(run_id, ledger_offset)
);

CREATE TABLE decision (
  decision_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE REFERENCES gate_event(event_id),
  selected_action TEXT NOT NULL,
  predicted_success REAL CHECK(predicted_success IS NULL OR (predicted_success >= 0 AND predicted_success <= 1)),
  predicted_utility REAL,
  predicted_cost_json TEXT CHECK(predicted_cost_json IS NULL OR json_valid(predicted_cost_json)),
  human_disposition TEXT CHECK(human_disposition IS NULL OR human_disposition IN ('accepted', 'edited', 'rejected')),
  human_correction_category TEXT,
  human_explanation TEXT,
  human_confidence REAL CHECK(human_confidence IS NULL OR (human_confidence >= 0 AND human_confidence <= 1))
);

CREATE TABLE decision_candidate (
  decision_id TEXT NOT NULL REFERENCES decision(decision_id),
  candidate_id TEXT NOT NULL,
  action_json TEXT NOT NULL CHECK(json_valid(action_json)),
  ordinal INTEGER NOT NULL CHECK(ordinal >= 0),
  selected INTEGER NOT NULL CHECK(selected IN (0, 1)),
  selection_probability REAL CHECK(selection_probability IS NULL OR (selection_probability > 0 AND selection_probability <= 1)),
  PRIMARY KEY(decision_id, candidate_id)
);

CREATE TABLE context_manifest (
  context_manifest_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(run_id),
  gate_event_id TEXT NOT NULL REFERENCES gate_event(event_id),
  task_atom_id TEXT NOT NULL REFERENCES atom(atom_id),
  task_contract_hash TEXT NOT NULL CHECK(length(task_contract_hash) = 64),
  worker_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  token_budget INTEGER NOT NULL CHECK(token_budget > 0),
  token_count INTEGER NOT NULL CHECK(token_count >= 0 AND token_count <= token_budget),
  tokenizer_name TEXT NOT NULL,
  tokenizer_version TEXT NOT NULL,
  policy_version_id TEXT NOT NULL REFERENCES policy_version(policy_version_id),
  state_offset INTEGER NOT NULL,
  state_event_hash TEXT,
  rendered_artifact_id TEXT NOT NULL REFERENCES artifact(artifact_id),
  context_hash TEXT NOT NULL CHECK(length(context_hash) = 64),
  exclusions_json TEXT NOT NULL CHECK(json_valid(exclusions_json)),
  created_at TEXT NOT NULL
);

CREATE TABLE context_item (
  context_manifest_id TEXT NOT NULL REFERENCES context_manifest(context_manifest_id),
  atom_id TEXT NOT NULL REFERENCES atom(atom_id),
  atom_content_hash TEXT NOT NULL CHECK(length(atom_content_hash) = 64),
  ordinal INTEGER NOT NULL CHECK(ordinal >= 0),
  selection_reason TEXT NOT NULL,
  token_count INTEGER NOT NULL CHECK(token_count >= 0),
  supports_atom_id TEXT REFERENCES atom(atom_id),
  hydrated_artifacts_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(hydrated_artifacts_json)),
  PRIMARY KEY(context_manifest_id, ordinal),
  UNIQUE(context_manifest_id, atom_id)
);

CREATE TABLE delegation (
  delegation_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(run_id),
  gate_event_id TEXT NOT NULL REFERENCES gate_event(event_id),
  context_manifest_id TEXT NOT NULL REFERENCES context_manifest(context_manifest_id),
  worker_id TEXT NOT NULL,
  contract_hash TEXT NOT NULL CHECK(length(contract_hash) = 64),
  authority_json TEXT NOT NULL CHECK(json_valid(authority_json)),
  runtime_name TEXT NOT NULL,
  runtime_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('prepared', 'running', 'completed', 'blocked', 'failed')),
  result_artifact_id TEXT REFERENCES artifact(artifact_id),
  result_hash TEXT CHECK(result_hash IS NULL OR length(result_hash) = 64),
  started_at TEXT,
  finished_at TEXT
);

CREATE TABLE model_request (
  model_request_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(run_id),
  gate_event_id TEXT NOT NULL REFERENCES gate_event(event_id),
  delegation_id TEXT REFERENCES delegation(delegation_id),
  parent_request_id TEXT REFERENCES model_request(model_request_id),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  model_config_hash TEXT NOT NULL CHECK(length(model_config_hash) = 64),
  request_hash TEXT NOT NULL CHECK(length(request_hash) = 64),
  response_hash TEXT CHECK(response_hash IS NULL OR length(response_hash) = 64),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL CHECK(status IN ('running', 'completed', 'failed', 'aborted'))
);

CREATE TABLE resource_usage (
  resource_usage_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(run_id),
  gate_event_id TEXT NOT NULL REFERENCES gate_event(event_id),
  model_request_id TEXT REFERENCES model_request(model_request_id),
  component_type TEXT NOT NULL CHECK(component_type IN (
    'driver', 'scout', 'worker', 'tool', 'verification', 'repair',
    'retry', 'escalation', 'reintegration', 'human'
  )),
  provider TEXT,
  model TEXT,
  input_tokens INTEGER CHECK(input_tokens IS NULL OR input_tokens >= 0),
  cached_input_tokens INTEGER CHECK(cached_input_tokens IS NULL OR cached_input_tokens >= 0),
  uncached_input_tokens INTEGER CHECK(uncached_input_tokens IS NULL OR uncached_input_tokens >= 0),
  output_tokens INTEGER CHECK(output_tokens IS NULL OR output_tokens >= 0),
  reasoning_tokens INTEGER CHECK(reasoning_tokens IS NULL OR reasoning_tokens >= 0),
  tool_call_count INTEGER CHECK(tool_call_count IS NULL OR tool_call_count >= 0),
  latency_ms INTEGER CHECK(latency_ms IS NULL OR latency_ms >= 0),
  monetary_estimate REAL CHECK(monetary_estimate IS NULL OR monetary_estimate >= 0),
  currency TEXT,
  quota_proxy_json TEXT CHECK(quota_proxy_json IS NULL OR json_valid(quota_proxy_json)),
  human_seconds REAL CHECK(human_seconds IS NULL OR human_seconds >= 0),
  rate_policy_version_id TEXT REFERENCES policy_version(policy_version_id),
  source_event_id TEXT NOT NULL REFERENCES gate_event(event_id),
  raw_usage_json TEXT NOT NULL CHECK(json_valid(raw_usage_json))
);

CREATE TABLE evaluation (
  evaluation_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(run_id),
  gate_event_id TEXT NOT NULL REFERENCES gate_event(event_id),
  delegation_id TEXT REFERENCES delegation(delegation_id),
  evaluator_kind TEXT NOT NULL,
  evaluator_version TEXT NOT NULL,
  contract_complete INTEGER NOT NULL CHECK(contract_complete IN (0, 1)),
  schema_valid INTEGER NOT NULL CHECK(schema_valid IN (0, 1)),
  verifier_passed INTEGER NOT NULL CHECK(verifier_passed IN (0, 1)),
  repair_required INTEGER NOT NULL CHECK(repair_required IN (0, 1)),
  accepted INTEGER NOT NULL CHECK(accepted IN (0, 1)),
  accuracy_score REAL CHECK(accuracy_score IS NULL OR (accuracy_score >= 0 AND accuracy_score <= 1)),
  goal_progress REAL CHECK(goal_progress IS NULL OR (goal_progress >= -1 AND goal_progress <= 1)),
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  artifact_id TEXT REFERENCES artifact(artifact_id),
  created_at TEXT NOT NULL
);

CREATE VIEW atom_effective_status AS
WITH RECURSIVE quarantined(atom_id) AS (
  SELECT DISTINCT aa.atom_id
  FROM atom_artifact aa
  JOIN artifact ar ON ar.artifact_id = aa.artifact_id
  WHERE ar.integrity_status != 'valid'
  UNION
  SELECT rel.source_atom_id
  FROM atom_relation rel
  JOIN quarantined q ON q.atom_id = rel.target_atom_id
  WHERE rel.relation_type IN ('depends_on', 'derived_from')
),
superseded(atom_id) AS (
  SELECT DISTINCT rel.target_atom_id
  FROM atom_relation rel
  JOIN atom source ON source.atom_id = rel.source_atom_id
  LEFT JOIN quarantined source_quarantine ON source_quarantine.atom_id = source.atom_id
  WHERE rel.relation_type = 'supersedes'
    AND source.declared_status = 'active'
    AND source_quarantine.atom_id IS NULL
)
SELECT atom.atom_id,
       CASE
         WHEN atom.declared_status IN ('invalid', 'suspect', 'historical', 'superseded') THEN atom.declared_status
         WHEN quarantined.atom_id IS NOT NULL THEN 'suspect'
         WHEN superseded.atom_id IS NOT NULL THEN 'superseded'
         ELSE atom.declared_status
       END AS effective_status
FROM atom
LEFT JOIN quarantined ON quarantined.atom_id = atom.atom_id
LEFT JOIN superseded ON superseded.atom_id = atom.atom_id;

CREATE INDEX atom_logical_key_idx ON atom(logical_key, declared_status);
CREATE INDEX atom_relation_target_idx ON atom_relation(target_atom_id, relation_type);
CREATE INDEX artifact_integrity_idx ON artifact(integrity_status);
CREATE INDEX gate_event_run_offset_idx ON gate_event(run_id, ledger_offset);
CREATE INDEX context_item_atom_idx ON context_item(atom_id, atom_content_hash);
CREATE INDEX model_request_run_idx ON model_request(run_id, started_at);
CREATE INDEX resource_usage_run_idx ON resource_usage(run_id, component_type);
CREATE INDEX evaluation_run_idx ON evaluation(run_id, verifier_passed, accepted);
