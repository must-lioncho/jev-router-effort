import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/jev-hermes.mjs', import.meta.url));
test('Hermes shared launcher installs middleware and forwards both ACP and terminal arguments', () => {
  const root = mkdtempSync(join(tmpdir(), 'jev-hermes-launch-'));
  try {
    const commands = join(root, 'bin');
    mkdirSync(commands);
    const log = join(root, 'args.jsonl');
    writeFileSync(join(commands, 'hermes'), `#!${process.execPath}\nimport('node:fs').then(fs => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2))+'\\n'));\n`, { mode: 0o755 });
    for (const args of [['acp', '--check'], ['chat', '--cli', '-q', 'hello']]) {
      const result = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8',
        env: { ...process.env, PATH: `${commands}:${process.env.PATH}`, HERMES_HOME: join(root, 'home') } });
      assert.equal(result.status, 0, result.stderr);
      const calls = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
      assert.deepEqual(calls.at(-1), args);
      assert.deepEqual(calls.at(-2), ['plugins', 'enable', 'jev-hermes', '--no-allow-tool-override']);
    }
    assert.equal(realpathSync(join(root, 'home/plugins/jev-hermes')),
      fileURLToPath(new URL('../src/hermes-plugin', import.meta.url)));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Hermes shared launcher is packaged and documents persistent automatic routing', () => {
  const result = spawnSync(process.execPath, [bin, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ACP.*terminal/i);
  assert.match(result.stdout, /profile/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(pkg.bin['jev-hermes'], 'bin/jev-hermes.mjs');
});

test('published Hermes runtime includes sources but no machine-specific Python bytecode', () => {
  const result = spawnSync('npm', ['pack', '--dry-run', '--json'], { encoding: 'utf8',
    cwd: fileURLToPath(new URL('..', import.meta.url)), timeout: 30000 });
  assert.equal(result.status, 0, result.stderr);
  const files = JSON.parse(result.stdout)[0].files.map(file => file.path);
  for (const file of ['src/hermes-plugin/__init__.py', 'src/hermes-plugin/plugin.yaml',
    'src/hermes-codex-plugin/__init__.py', 'src/hermes-worker.mjs', 'docs/hermes.md']) {
    assert.ok(files.includes(file), `missing runtime file: ${file}`);
  }
  assert.deepEqual(files.filter(file => file.includes('__pycache__') || file.endsWith('.pyc')), []);
});
