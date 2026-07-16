export const ADMITTED_AGENTS = new Set([
  'phoenix_scout',
  'phoenix_implementer',
  'phoenix_falsifier',
  'phoenix_test_adversary',
  'phoenix_record_auditor',
  'phoenix_omp_specialist',
]);

function requestedAgents(input) {
  if (Array.isArray(input?.tasks)) return input.tasks.map(item => item?.agent);
  return [input?.agent];
}

export function validateDelegation(input) {
  for (const agent of requestedAgents(input)) {
    if (typeof agent !== 'string' || !ADMITTED_AGENTS.has(agent)) {
      return `Agent ${JSON.stringify(agent ?? null)} is not admitted. Use one exact phoenix_* profile from AGENTS.md.`;
    }
  }
  return null;
}
