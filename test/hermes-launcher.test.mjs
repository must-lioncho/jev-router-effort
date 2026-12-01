import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/jev-hermes-codex.mjs', import.meta.url));
test('dedicated Hermes launcher explains OAuth scope without loading credentials', () => {
  const result = spawnSync(process.execPath, [bin, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Codex OAuth/);
  assert.match(result.stdout, /effort/);
});
test('dedicated launcher refuses provider and unsupported mode overrides before launch', () => {
  for (const args of [['--provider', 'anthropic'], ['--provider=openai'], ['--profile', 'other'], ['gateway'], ['model']]) {
    const result = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2, `${args}: ${result.stderr}`);
    assert.match(result.stderr, /Codex OAuth|chat only/);
  }
});
