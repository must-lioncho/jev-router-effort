import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { antiArgs, antiFlag, antiUpstream, resolveAnti } from "../src/anti-cli.mjs";
import { AGY_DEFAULT_UPSTREAM } from "../src/agy-proxy.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("starts on the Jev Router row unless the user chose a model", () => {
  assert.deepEqual(antiArgs([]), ["--model", "jev-router"]);
  assert.deepEqual(antiArgs(["-p", "hi"]), ["--model", "jev-router", "-p", "hi"]);
  assert.deepEqual(antiArgs(["--model", "claude-sonnet-4-6"]), ["--model", "claude-sonnet-4-6"]);
  assert.deepEqual(antiArgs(["--model=gemini-3.1-pro-low"]), ["--model=gemini-3.1-pro-low"]);
  assert.equal(antiFlag(["--effort", "high"], "--model"), false);
});

test("ACP uses its endpoint flag and selects models through the protocol", () => {
  const proxy = "http://127.0.0.1:12345";
  assert.deepEqual(antiArgs(["acp", "--stdio"], proxy), ["acp", "--stdio", "--cloud_code_endpoint", proxy]);
  assert.deepEqual(antiArgs(["acp"]), ["acp"]);
  assert.equal(antiUpstream(["acp"], {}), AGY_DEFAULT_UPSTREAM);
  assert.equal(antiUpstream(["acp"], { CLOUD_CODE_URL: "https://env.example" }), "https://env.example");
  assert.equal(antiUpstream(["acp", "--cloud_code_endpoint", "https://first.example", "--cloud_code_endpoint=https://last.example"], {}), "https://last.example");
  assert.equal(antiUpstream(["-p", "--cloud_code_endpoint=https://prompt.example"], {}), AGY_DEFAULT_UPSTREAM);
});

test("aliases dispatch to the AGY CLI and do not rename the upstream executable", () => {
  const bins = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).bin;
  assert.equal(bins.jev, "bin/jev.mjs");
  assert.equal(bins["jev-a"], "bin/jev-anti.mjs");
  assert.equal(bins["jev-agy"], bins["jev-a"]);
  assert.equal(bins["jev-antigravity"], bins["jev-anti"]);
  assert.equal(bins.anti, undefined);
  assert.equal(bins.agy, undefined);
  assert.equal(spawnSync(process.execPath, [join(root, "bin/jev.mjs"), "--help"], { stdio: "ignore" }).status, 0);
});

// The fake records how it was launched, so the test sees exactly what AGY would receive.
function fakeAgy(t) {
  const temp = mkdtempSync(join(tmpdir(), "jev-agy-native-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const record = join(temp, "launch.json");
  const script = `#!/usr/bin/env node
require("fs").writeFileSync(${JSON.stringify(record)}, JSON.stringify({ args: process.argv.slice(2), url: process.env.CLOUD_CODE_URL ?? null }));
process.exit(44);
`;
  for (const name of ["agy", "antigravity"]) {
    writeFileSync(join(temp, name), script);
    chmodSync(join(temp, name), 0o755);
  }
  const run = (entry, args, extraEnv) => {
    // HOME and cwd point at the temp dir so no real .env or Keychain key leaks in; PATH holds
    // only the fake and node, which also hides the macOS `security` tool.
    const env = { PATH: `${temp}:${dirname(process.execPath)}`, HOME: temp, ...extraEnv };
    const status = spawnSync(process.execPath, [join(root, entry), ...args], { cwd: temp, env, stdio: "ignore", timeout: 10000 }).status;
    return { status, ...JSON.parse(readFileSync(record, "utf8")) };
  };
  return { temp, run };
}

test("prefers the official agy binary over the antigravity name", (t) => {
  const { temp } = fakeAgy(t);
  assert.equal(resolveAnti(temp)?.file, join(temp, "agy"));
  rmSync(join(temp, "agy"));
  assert.equal(resolveAnti(temp)?.file, join(temp, "antigravity"));
});

test("native executable discovery skips the Orca PATH shim", { skip: process.platform === "win32" }, (t) => {
  const { temp } = fakeAgy(t);
  const shim = join(temp, "shim");
  mkdirSync(shim);
  symlinkSync(join(root, "bin/jev-anti.mjs"), join(shim, "agy"));
  assert.equal(resolveAnti(`${shim}:${temp}`)?.file, join(temp, "agy"));
  assert.equal(resolveAnti(shim), null, "the launcher must never launch itself recursively");
});

test("with a Jev key every entry point routes the native UI through the proxy", (t) => {
  const { run } = fakeAgy(t);
  for (const [entry, ...args] of [["bin/jev.mjs", "-A"], ["bin/jev-anti.mjs"]]) {
    const launch = run(entry, args, { TYPESAFE_API_KEY: "test" });
    assert.equal(launch.status, 44, `${entry} should forward AGY's exit status`);
    assert.deepEqual(launch.args, ["--model", "jev-router"]);
    assert.match(launch.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  }
  const manual = run("bin/jev-anti.mjs", ["--model", "claude-sonnet-4-6"], { TYPESAFE_API_KEY: "test" });
  assert.deepEqual(manual.args, ["--model", "claude-sonnet-4-6"]);
  assert.match(manual.url, /^http:\/\/127\.0\.0\.1:/, "manual sessions keep the picker's Jev Router row");
  const chat = run("bin/jev-anti.mjs", ["acp", "--stdio"], { TYPESAFE_API_KEY: "test" });
  assert.equal(chat.status, 44);
  assert.deepEqual(chat.args, ["acp", "--stdio", "--cloud_code_endpoint", chat.url]);
});

test("without a key, and for subcommands, AGY runs unchanged", (t) => {
  const { run } = fakeAgy(t);
  const plain = run("bin/jev-anti.mjs", []);
  assert.deepEqual([plain.status, plain.args, plain.url], [44, [], null]);
  const models = run("bin/jev-anti.mjs", ["models"], { TYPESAFE_API_KEY: "test" });
  assert.deepEqual([models.args, models.url], [["models"], null]);
});

test("zsh integration forwards ordinary agy calls and preserves native bypass", {
  skip: spawnSync("zsh", ["--version"]).status !== 0,
}, (t) => {
  const { temp } = fakeAgy(t);
  const record = join(temp, "routed.json");
  writeFileSync(join(temp, "jev-agy"), `#!/usr/bin/env node
require("fs").writeFileSync(${JSON.stringify(record)}, JSON.stringify(process.argv.slice(2)));
process.exit(37);
`);
  chmodSync(join(temp, "jev-agy"), 0o755);
  const env = { PATH: `${temp}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: temp };
  const helper = join(root, "src/agy-shell.zsh");
  const args = ["--dangerously-skip-permissions", "--model", "gemini-4-argon-high", "-p", "a quoted prompt with spaces"];
  const routed = spawnSync("zsh", ["-f", "-c", 'alias agy=false\nsource "$1"\nsource "$1"\nshift\nagy "$@"', "test", helper, ...args], { env });
  assert.equal(routed.status, 37, routed.stderr?.toString());
  assert.deepEqual(JSON.parse(readFileSync(record, "utf8")), args);

  const native = spawnSync("zsh", ["-f", "-c", 'source "$1"\ncommand agy models', "test", helper], { env });
  assert.equal(native.status, 44, native.stderr?.toString());
  assert.deepEqual(JSON.parse(readFileSync(join(temp, "launch.json"), "utf8")).args, ["models"]);
});
