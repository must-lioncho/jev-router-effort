import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const worker = new URL('../src/hermes-worker.mjs', import.meta.url);
test('shared Hermes worker routes a gateway payload without forwarding session IDs to classifier', async () => {
  assert.ok(existsSync(worker), 'shared gateway classifier worker is missing');
  const { classifyHermes } = await import(worker);
  const payload = { sessionId: 'acp-session', turnId: 'turn-1', prompt: 'hello',
    current: 'gpt-6.1-luna', currentEffort: 'low', models: [{ slug: 'gpt-6.1-luna',
      visibility: 'list', supported_reasoning_levels: [{ effort: 'low' }, { effort: 'high' }] }] };
  const decision = await classifyHermes(payload, { route: async value => {
    assert.equal(value.sessionId, undefined);
    assert.equal(value.turnId, undefined);
    return { choice: 'gpt-6.1-luna', confidence: 1, effort: 'high' };
  }, statusId: '' });
  assert.equal(decision.model, 'gpt-6.1-luna');
  assert.equal(decision.effort, 'high');
});
