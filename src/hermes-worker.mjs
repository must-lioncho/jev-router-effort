import { pathToFileURL } from 'node:url';
import { startHermesRouter } from './hermes-codex-router.mjs';
import { envFiles, loadJevKey } from './credentials.mjs';

/** One bounded classification process, independent of ACP/TUI launch environments. */
export async function classifyHermes(payload, { route, statusId = `hermes-${payload.sessionId ?? ''}` } = {}) {
  const router = await startHermesRouter({ route, statusId });
  try {
    const response = await fetch(router.url, { method: 'POST',
      headers: { authorization: `Bearer ${router.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Hermes routing validation failed.');
    return await response.json();
  } finally {
    router.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let body = '';
    for await (const chunk of process.stdin) {
      body += chunk;
      if (Buffer.byteLength(body) > 1024 * 1024) throw new Error('Input too large.');
    }
    // Do not load project .env files or provider secrets into the routing subprocess.
    loadJevKey({ files: envFiles().slice(1) });
    if (!process.env.JEV_API_KEY && !process.env.TYPESAFE_API_KEY) throw new Error('JEV key unavailable.');
    delete process.env.JEV_DUMP;
    process.stdout.write(JSON.stringify(await classifyHermes(JSON.parse(body))));
  } catch {
    process.stderr.write('[jev-hermes] Classification unavailable.\n');
    process.exitCode = 1;
  }
}
