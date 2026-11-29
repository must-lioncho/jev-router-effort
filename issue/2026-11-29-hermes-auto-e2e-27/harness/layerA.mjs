// Layer A: same Node routing code Hermes uses (startHermesRouter + askJev), no Hermes/ACP.
// Captures JEV's raw answer next to the final decision so classifier vs pipeline can be separated.
import { readFileSync, writeFileSync } from 'node:fs';
const R = '/Users/lioncho/Work/lion_personal/jev-router/src/';
const { startHermesRouter } = await import(R + 'hermes-codex-router.mjs');
const { askJev } = await import(R + 'router.mjs');
const { envFiles, loadJevKey } = await import(R + 'credentials.mjs');
loadJevKey({ files: envFiles().slice(1) });

const S = new URL('.', import.meta.url).pathname;
const catalog = JSON.parse(readFileSync(S + 'catalog.json'));
const cases = JSON.parse(readFileSync(S + (process.env.CASES || 'cases.json')));
const repeats = Number(process.argv[2] ?? 3);
const visible = catalog.filter(m => m.slug.startsWith('gpt-') && !['hide', 'hidden'].includes(m.visibility));
const sets = {
  normal: { models: catalog, current: 'gpt-6.2-sol' },  // fast alias: every listed model has priority, same set
  ultrafast: { models: catalog.filter(m => visible.includes(m) && (m.service_tiers || []).some(t => t.id === 'ultrafast')),
               current: 'gpt-6.2-sol' },
};
const out = [];
for (const [setName, set] of Object.entries(sets)) {
  for (const c of cases) {
    for (let r = 0; r < repeats; r++) {
      let raw = null;
      const route = async (args) => (raw = await askJev(args));
      const router = await startHermesRouter({ route, statusId: '' });
      try {
        const res = await fetch(router.url, { method: 'POST',
          headers: { authorization: `Bearer ${router.token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ prompt: c.prompt, current: set.current, currentEffort: 'medium',
            contextTokens: 14000, sessionId: 'diag', turnId: String(r), models: set.models }) });
        const final = await res.json();
        const row = { set: setName, id: c.id, target: c.target, r,
          rawModel: raw?.choice, rawConf: raw?.confidence, rawEffort: raw?.effort,
          effortConf: raw?.effortConfidence, effortProbs: raw?.effortProbabilities,
          metrics: raw?.metrics, final };
        out.push(row);
        console.log(JSON.stringify({ set: setName, id: c.id, r, raw: `${raw?.choice}/${raw?.effort}`,
          final: `${final.model}/${final.effort} ${final.reason}`,
          m: raw?.metrics && Object.fromEntries(Object.entries(raw.metrics).map(([k, v]) => [k, +v.toFixed(2)])) }));
      } finally { router.close(); }
    }
  }
}
writeFileSync(S + (process.env.OUT || 'layerA.json'), JSON.stringify(out, null, 1));
