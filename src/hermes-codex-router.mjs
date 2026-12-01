import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { codexModels, effortForModel } from './codex-proxy.mjs';
import { askJev } from './router.mjs';
import { decide } from './policy.mjs';
import { availableTiers, shouldUseExactModel } from './config.mjs';
import { writeDecision } from './status.mjs';

// No OAuth token or full conversation crosses this local classification bridge.
export async function startHermesRouter({ route = askJev, statusId = '' } = {}) {
  const token = randomBytes(32).toString('hex');
  const server = http.createServer((req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${token}`) return reply(403, { error: 'Forbidden' });
    if (req.method !== 'POST' || req.url !== '/route') return reply(404, { error: 'Not found' });
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 1024 * 1024) req.destroy();
      else chunks.push(chunk);
    });
    req.on('end', async () => {
      try {
        const input = JSON.parse(Buffer.concat(chunks));
        // supported_in_api describes the public API, not subscription availability.
        const catalog = (input.models ?? []).filter(m => /^gpt-[\w.-]+$/.test(m.slug ?? '') &&
          !['hide', 'hidden'].includes(m.visibility));
        const models = codexModels(new Map(catalog.map(m => [m.slug, { ...m, supported_in_api: true }])))
          .filter(m => availableTiers().includes(m.tier));
        const current = models.find(m => m.id === input.current);
        if (!current) return reply(422, { error: 'Current model is not in the OAuth account catalog.' });
        const prompt = String(input.prompt ?? '').slice(0, 12000);
        const contextTokens = Math.max(0, Number(input.contextTokens) || 0);
        const answer = await route({ prompt, current: current.id, currentEffort: input.currentEffort,
          contextTokens, models, efforts: [...new Set(models.flatMap(m => m.efforts))] });
        const chosen = models.find(m => m.id === answer?.choice);
        const decision = decide({ prompt, jev: chosen && { ...answer, choice: chosen.tier },
          current: current.tier, available: [...new Set(models.map(m => m.tier))], contextTokens });
        const model = shouldUseExactModel(decision.reason, chosen?.tier, decision.tier) ? chosen
          : decision.tier === current.tier ? current : models.find(m => m.tier === decision.tier) ?? current;
        const effort = effortForModel(model, answer?.effort, input.currentEffort);
        const result = { model: model.id, effort, reason: decision.reason };
        writeDecision(statusId, { ...result, confidence: answer?.confidence ?? null, at: Date.now() });
        if (statusId) process.stderr.write(`[jev-hermes-codex] ${result.model} · effort=${effort ?? 'default'} · ${result.reason}\n`);
        reply(200, result);
      } catch {
        // Never echo submitted prompts, headers or provider errors into diagnostics.
        reply(503, { error: 'JEV classification failed.' });
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { url: `http://127.0.0.1:${server.address().port}/route`, token, close: () => server.close() };
}
