# Result

The ordinary `agy` command now runs the existing `jev-agy` integration in new zsh sessions on this Mac. `src/agy-shell.zsh` owns the small shell function. The existing `~/.config/jev-router/shell.zsh`, loaded by `~/.zshrc`, sources that file. The original local integration is backed up at `~/.config/jev-router/shell.zsh.before-agy-20261120`.

The README documents the reusable installation command. Tests cover repeated sourcing, replacement of a prior alias, exact forwarding of permission/model/prompt arguments, exit-status forwarding and the native `command agy` bypass. The native binary stays accessible for direct callers and updates.

## Verification

- AGY 1.5.13 native `/model` UI showed `Jev Router (auto)` first and selected. The other model families were present.
- `zsh -lic 'whence -w agy; functions agy'` identified the installed function and its call to `jev-agy`.
- A real print request through ordinary `agy` returned a JEV decision for `gemini-3.8-flash-low` with confidence 0.99, followed by exactly `JEV_AGY_SHELL_OK`. Exit 0. Private transcript is in `private/shell-smoke.log`.
- `zsh -lic 'agy models'` returned the signed-in native model catalog. Exit 0.
- Focused AGY regression tests passed 39/39. Exit 0.
- Final `npm test` passed 300/300, with no skipped tests. Exit 0. Private output is in `private/npm-test.log`.
- `zsh -n` passed for both the tracked helper and installed shell integration. Exit 0.
- `npm pack --dry-run --json` confirmed that the helper is included in the package. Exit 0.
- `git diff --check` passed. Exit 0.

## Scope and evidence limits

Existing shells need to source `~/.config/jev-router/shell.zsh`, or the user can open a new terminal. An already-running AGY process keeps its launch configuration. Direct executable callers can use `jev-agy` to opt into the proxy.

The 24-hour analysis found 225 eligible sessions and sampled 50 (22.2%). Those sampled outcomes were not reviewed for this launcher change. No comparative performance claims or routing-policy updates were made. Automatic candidates retain the existing Gemini 3.8 Flash and Gemini 4 Argon configuration. The user feedback intake remains unverified in the analyzer because it is a screenshot report rather than a matched session packet.

The advertised Claude-Mem observation and work-state tools were unavailable in this session. Issue files provide the task record. Existing untracked work was preserved.

Commit is the scoped commit containing this result, obtainable with `git log -1 -- issue/2026-11-20-agy-shell-routing/result.md`.
