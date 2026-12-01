import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, lstatSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = fileURLToPath(new URL('./hermes-plugin', import.meta.url));
const SELF = fileURLToPath(new URL('../bin/jev-hermes.mjs', import.meta.url));
const HELP = `jev-hermes — automatic model + effort for Hermes ACP and terminal
Usage: jev-hermes [native Hermes arguments]
       jev-hermes acp
       jev-hermes chat --cli
       jev-hermes --install-only
Installs/enables the profile-wide jev-hermes execution middleware in the active HERMES_HOME.
Native hermes, Orca Chat and Terminal then share automatic per-turn routing, including a
running gateway (hot reload; no session restart). Codex OAuth GPT models only for now;
other providers remain native. /model and /reasoning are seeds while enabled, not pins.
If routing is unavailable Hermes retains its native model/effort. OAuth remains Hermes-owned.
Disable with: hermes plugins disable jev-hermes
`;

export function resolveHermes(path = process.env.PATH ?? '') {
  for (const dir of path.split(process.platform === 'win32' ? ';' : ':')) {
    for (const ext of process.platform === 'win32' ? ['.exe', '.cmd', ''] : ['']) {
      const file = join(dir, `hermes${ext}`);
      try {
        accessSync(file, constants.X_OK);
        if (realpathSync(file) !== SELF) return file;
      } catch { /* next */ }
    }
  }
  return null;
}

export async function runHermes(args = process.argv.slice(2)) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    process.stdout.write(HELP);
    return 0;
  }
  if (args.some(arg => /^(--profile|--safe-mode|--ignore-user-config)(=|$)/.test(arg) || arg === '-p')) {
    process.stderr.write('[jev-hermes] Use the active HERMES_HOME; plugin-bypassing modes are not routed.\n');
    return 2;
  }
  const command = resolveHermes();
  if (!command) throw new Error('Install Hermes first: https://hermes-agent.nousresearch.com/docs/');
  const plugins = join(process.env.HERMES_HOME || join(homedir(), '.hermes'), 'plugins');
  const target = join(plugins, 'jev-hermes');
  let present = false;
  try { lstatSync(target); present = true; } catch { /* absent */ }
  if (present) {
    if (realpathSync(target) !== realpathSync(PLUGIN)) throw new Error('Refusing to overwrite an unowned jev-hermes plugin.');
  } else {
    mkdirSync(plugins, { recursive: true });
    symlinkSync(PLUGIN, target, 'dir');
  }
  const enabled = spawnSync(command, ['plugins', 'enable', 'jev-hermes', '--no-allow-tool-override'],
    { encoding: 'utf8', env: process.env });
  if (enabled.status !== 0) throw new Error('Could not enable Hermes routing middleware.');
  if (args.length === 1 && args[0] === '--install-only') {
    process.stderr.write('[jev-hermes] Profile middleware enabled for ACP and terminal.\n');
    return 0;
  }
  return await new Promise(resolve => {
    const child = spawn(command, args, { stdio: 'inherit', env: process.env });
    const interrupt = () => child.kill('SIGINT');
    const terminate = () => child.kill('SIGTERM');
    process.on('SIGINT', interrupt);
    process.on('SIGTERM', terminate);
    const finish = code => {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', terminate);
      resolve(code);
    };
    child.once('error', () => finish(1));
    child.once('exit', (code, signal) => finish(code ?? (signal === 'SIGINT' ? 130 : 1)));
  });
}
