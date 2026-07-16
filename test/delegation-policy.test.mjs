import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMITTED_AGENTS, validateDelegation } from '../lib/delegation-policy.mjs';

test('only the six exact Phoenix profiles are admitted', () => {
  assert.equal(ADMITTED_AGENTS.size, 6);
  for (const agent of ADMITTED_AGENTS) assert.equal(validateDelegation({ agent }), null);
});

test('generic, omitted, aliased, invented, and mixed batch routes fail closed', () => {
  for (const input of [
    {},
    { agent: 'default' },
    { agent: 'scout' },
    { agent: 'phoenix_reviewer' },
    { tasks: [{ agent: 'phoenix_scout' }, { agent: 'default' }] },
  ]) {
    assert.match(validateDelegation(input), /not admitted/);
  }
});
