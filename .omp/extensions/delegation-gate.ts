import { validateDelegation } from '../../lib/delegation-policy.mjs';

export { validateDelegation };

export default async function delegationGate(pi: any) {
  pi.on('session_start', async () => {
    await pi.setActiveTools(['task', 'ask']);
  });
  pi.on('tool_call', async (event: any) => {
    if (event.toolName !== 'task') return undefined;
    const reason = validateDelegation(event.input);
    return reason ? { block: true, reason: `MYTHIPI_DELEGATION_BLOCKED: ${reason}` } : undefined;
  });
}
