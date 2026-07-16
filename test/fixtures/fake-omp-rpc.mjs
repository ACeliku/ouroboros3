import process from 'node:process';

const scenario = process.argv[2];
let buffer = '';
let hostToolNames = scenario === 'ambient-tool' ? ['generate_image'] : [];
let steeringMode = 'one-at-a-time';
let interruptMode = 'immediate';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buffer += chunk;
  while (buffer.includes('\n')) {
    const at = buffer.indexOf('\n');
    const line = buffer.slice(0, at).trim();
    buffer = buffer.slice(at + 1);
    if (!line) continue;
    const command = JSON.parse(line);
    if (command.type === 'get_state') {
      if (scenario === 'absolute-setup-hang') continue;
      send({ id: command.id, type: 'response', command: 'get_state', success: true, data: { model: { provider: 'openai-codex', id: 'gpt-5.6-luna' }, thinkingLevel: 'medium', dumpTools: hostToolNames.map(name => ({ name })), steeringMode, interruptMode } });
    } else if (command.type === 'set_host_tools') {
      if (scenario === 'uncorrelated-control-error') {
        send({ type: 'response', command: 'parse', success: false, error: 'RPC host tool conflicts with an existing tool' });
        continue;
      }
      hostToolNames = (command.tools || []).map(tool => tool.name);
      send({ id: command.id, type: 'response', command: 'set_host_tools', success: true, data: { toolNames: hostToolNames } });
    } else if (command.type === 'set_auto_retry' || command.type === 'set_auto_compaction') {
      send({ id: command.id, type: 'response', command: command.type, success: true, data: { enabled: command.enabled } });
    } else if (command.type === 'set_steering_mode') {
      steeringMode = command.mode;
      send({ id: command.id, type: 'response', command: command.type, success: true, data: { mode: steeringMode } });
    } else if (command.type === 'set_interrupt_mode') {
      interruptMode = command.mode;
      send({ id: command.id, type: 'response', command: command.type, success: true, data: { mode: interruptMode } });
    } else if (command.type === 'prompt') {
      if (scenario === 'absolute-steer-success') {
        setTimeout(() => {
          send({ id: command.id, type: 'response', command: 'prompt', success: true, data: { agentInvoked: true } });
          send({ type: 'agent_start' });
        }, 100);
        continue;
      }
      if (scenario === 'local-only') {
        send({ id: command.id, type: 'response', command: 'prompt', success: true, data: {} });
        send({ type: 'prompt_result', id: command.id, agentInvoked: false });
        continue;
      }
      send({ id: command.id, type: 'response', command: 'prompt', success: true, data: { agentInvoked: true } });
      send({ type: 'agent_start' });
      if (scenario === 'interrupt') process.exit(17);
      if (scenario === 'hang') continue;
      if (scenario === 'steer-tool') {
        send({ type: 'host_tool_call', id: 'host-1', toolCallId: 'tool-1', toolName: 'slow_host', arguments: {} });
        continue;
      }
      if (scenario === 'success') {
        const text = '{"status":"completed"}';
        const message = { role: 'assistant', timestamp: 1783876000000, stopReason: 'stop', content: [{ type: 'text', text }], usage: { input: 10, output: 5, cacheRead: 2, cacheWrite: 0, totalTokens: 17, reasoningTokens: 1, cost: { total: 0.01 } } };
        send({ type: 'message_end', message });
        send({ type: 'agent_end', messages: [message] });
      }
      if (scenario === 'provider-error') {
        const message = { role: 'assistant', timestamp: 1783876000001, stopReason: 'error', errorMessage: 'usage_limit_reached', content: [], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, reasoningTokens: 0, cost: { total: 0 } } };
        send({ type: 'message_end', message });
        send({ type: 'agent_end', messages: [message] });
      }
    } else if (command.type === 'steer') {
      send({ id: command.id, type: 'response', command: 'steer', success: true, data: {} });
      if (scenario === 'steer-success' || scenario === 'absolute-steer-success') {
        const text = '{"status":"completed"}';
        const message = { role: 'assistant', timestamp: 1783876000002, stopReason: 'stop', content: [{ type: 'text', text }], usage: { input: 12, output: 6, cacheRead: 2, cacheWrite: 0, totalTokens: 20, reasoningTokens: 1, cost: { total: 0.02 } } };
        send({ type: 'message_end', message });
        send({ type: 'agent_end', messages: [message] });
      }
      if (scenario === 'steer-tool') {
        send({ type: 'host_tool_cancel', id: 'host-cancel-1', targetId: 'host-1' });
        const text = '{"status":"completed"}';
        const message = { role: 'assistant', timestamp: 1783876000003, stopReason: 'stop', content: [{ type: 'text', text }], usage: { input: 10, output: 5, cacheRead: 2, cacheWrite: 0, totalTokens: 17, reasoningTokens: 1, cost: { total: 0.01 } } };
        send({ type: 'message_end', message });
        send({ type: 'agent_end', messages: [message] });
      }
    } else if (command.type === 'get_session_stats') {
      const tokens = scenario === 'provider-error'
        ? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, reasoning: 0 }
        : { input: 10, output: 5, cacheRead: 2, cacheWrite: 0, total: 17, reasoning: 1 };
      send({ id: command.id, type: 'response', command: 'get_session_stats', success: true, data: { tokens } });
    }
  }
});

function send(frame) {
  process.stdout.write(`${JSON.stringify(frame)}\n`);
}
