import test from 'node:test';
import assert from 'node:assert/strict';
import { startHermesRouter } from '../src/hermes-codex-router.mjs';

const models = ['gpt-6.1-luna', 'gpt-6.1-sol'].map(slug => ({
  slug, supported_in_api: false, visibility: 'list',
  supported_reasoning_levels: [{ effort: 'low' }, { effort: 'high' }],
  default_reasoning_level: 'low',
}));

test('Hermes bridge selects an exact OAuth catalog model and supported effort', async (t) => {
  const router = await startHermesRouter({ route: async input => {
    assert.deepEqual(input.models.map(m => m.id), models.map(m => m.slug));
    assert.deepEqual(input.efforts, ['low', 'high']);
    return { choice: 'gpt-6.1-sol', confidence: 0.99, effort: 'high' };
  } });
  t.after(router.close);
  const response = await fetch(router.url, { method: 'POST', headers: {
    authorization: `Bearer ${router.token}`, 'content-type': 'application/json',
  }, body: JSON.stringify({ models, current: models[0].slug, prompt: 'debug this race', contextTokens: 100 }) });
  assert.equal(response.status, 200);
  const decision = await response.json();
  assert.equal(decision.model, 'gpt-6.1-sol');
  assert.equal(decision.effort, 'high');
});

test('Hermes bridge rejects untrusted callers and never invents unsupported model/effort', async (t) => {
  const router = await startHermesRouter({ route: async () => ({ choice: 'claude-opus', confidence: 1, effort: 'ultra' }) });
  t.after(router.close);
  assert.equal((await fetch(router.url, { method: 'POST' })).status, 403);
  const response = await fetch(router.url, { method: 'POST', headers: {
    authorization: `Bearer ${router.token}`, 'content-type': 'application/json',
  }, body: JSON.stringify({ models, current: models[0].slug, currentEffort: 'low', prompt: 'hello' }) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { model: 'gpt-6.1-luna', effort: 'low', reason: 'jev-unavailable/no-change' });
});
