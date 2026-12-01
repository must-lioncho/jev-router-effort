import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHermesRouter } from './hermes-codex-router.mjs';
import { checkKey, loadJevKey } from './credentials.mjs';

const PREFLIGHT = fileURLToPath(new URL('./hermes-codex-preflight.py', import.meta.url));
const PLUGIN = fileURLToPath(new URL('./hermes-codex-plugin', import.meta.url));
const HELP = `jev-hermes-codex — Hermes chat with Codex OAuth only
Usage: jev-hermes-codex [Hermes chat options]
       jev-hermes-codex -q "your task"
Routes each user turn to an account-catalog GPT model and supported reasoning effort.
Hermes owns OAuth credentials; no public OpenAI API or other-provider fallback.
The first launch installs/enables the bundled, launcher-only execution middleware.
Requires: Hermes, its Python environment, a Codex OAuth login, and a JEV key.
HERMES_PYTHON may select Hermes's Python for the read-only fallback preflight.
The normal Hermes config is retained, but fallback chains and foreign delegation are refused.
This launcher is chat only; --profile is not supported (use the active HERMES_HOME).
/model and /reasoning values are routing seeds, not pins: this launcher stays automatic.
For fixed model/effort use ordinary hermes instead. See docs/hermes-codex.md.
`;

function executable(name) {
  for (const dir of (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':')) {
    const file = join(dir, name);
    try { accessSync(file, constants.X_OK); return realpathSync(file); } catch { /* next */ }
  }
  return null;
}

function hermesPython(command) {
  const firstLine = readFileSync(command, 'utf8').split('\n')[0];
  const shebang = /^#!(\/.*python\S*)$/.exec(firstLine)?.[1];
  const candidates = [process.env.HERMES_PYTHON, shebang,
    join(dirname(command), 'python3'), join(homedir(), '.hermes/hermes-agent/venv/bin/python3')];
  return candidates.find(file => {
    if (!file) return false;
    try { accessSync(file, constants.X_OK); return true; } catch { return false; }
  });
}

export async function runHermesCodexOAuth(args = process.argv.slice(2)) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(HELP);
    return;
  }
  if (args[0] === 'chat') args = args.slice(1);
  // Only native chat options: never permit a second command to bypass the provider flag.
  if ((args[0] && !args[0].startsWith('-')) || args.some(arg =>
    /^(--provider|--profile|--safe-mode|--ignore-user-config)(=|$)/.test(arg) || arg === '-p')) {
    process.stderr.write('[jev-hermes-codex] Codex OAuth chat only; provider/profile overrides are not allowed.\n');
    process.exitCode = 2;
    return;
  }
  const command = executable('hermes');
  if (!command) throw new Error('Install Hermes first: https://hermes-agent.nousresearch.com/docs/');
  const python = hermesPython(command);
  if (!python) throw new Error('Set HERMES_PYTHON to the Python executable used by your Hermes installation.');
  const checked = spawnSync(python, [PREFLIGHT], { stdio: 'inherit', env: process.env });
  if (checked.status !== 0) {
    process.exitCode = checked.status ?? 1;
    return;
  }
  const plugins = join(process.env.HERMES_HOME || join(homedir(), '.hermes'), 'plugins');
  const installed = join(plugins, 'jev-hermes-codex');
  let present = existsSync(installed);
  try { present ||= lstatSync(installed).isSymbolicLink(); } catch { /* absent */ }
  if (present) {
    if (realpathSync(installed) !== realpathSync(PLUGIN)) throw new Error('Existing jev-hermes-codex plugin is not owned by this checkout; refusing to overwrite it.');
  } else {
    mkdirSync(plugins, { recursive: true });
    symlinkSync(PLUGIN, installed, 'dir');
  }
  const enabled = spawnSync(command, ['plugins', 'enable', 'jev-hermes-codex', '--no-allow-tool-override'], { encoding: 'utf8' });
  if (enabled.status !== 0) throw new Error('Could not enable the Codex OAuth routing middleware.');
  loadJevKey();
  const missing = checkKey('jev-hermes-codex');
  if (missing != null) { process.exitCode = missing; return; }
  const statusId = `hermes-codex-${process.pid}`;
  const router = await startHermesRouter({ statusId });
  const env = { ...process.env, JEV_HERMES_CODEX_URL: router.url,
    JEV_HERMES_CODEX_TOKEN: router.token, JEV_CODEX_STATUS_ID: statusId };
  // Dumping bodies could persist OAuth-session data; the dedicated launcher disables it.
  delete env.JEV_DUMP;
  const verified = spawnSync(python, [PREFLIGHT, '--verify-plugin'], { env, stdio: 'inherit' });
  if (verified.status !== 0) { router.close(); process.exitCode = verified.status ?? 1; return; }
  process.stderr.write('[jev-hermes-codex] Codex OAuth only · model=auto · effort=auto\n');
  const child = spawn(command, ['chat', '--provider', 'openai-codex', ...args], { stdio: 'inherit', env });
  const forward = signal => child.kill(signal);
  const interrupt = () => forward('SIGINT');
  const terminate = () => forward('SIGTERM');
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);
  await new Promise(resolve => {
    child.once('error', error => {
      process.stderr.write(`[jev-hermes-codex] Could not start Hermes: ${error.message}\n`);
      process.exitCode = 1;
      resolve();
    });
    child.once('exit', (code, signal) => {
      process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 1);
      resolve();
    });
  });
  process.off('SIGINT', interrupt);
  process.off('SIGTERM', terminate);
  router.close();
}
