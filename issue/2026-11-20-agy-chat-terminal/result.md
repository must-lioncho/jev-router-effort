# Result

AGY works with JEV Router in both Orca Chat and Terminal on this Mac.

## Changes

- `src/anti-cli.mjs` recognizes ACP startup. It supplies the proxy through `--cloud_code_endpoint` and allows ACP to select the model through its protocol. An explicit upstream endpoint becomes the proxy upstream.
- Native executable discovery skips a symlink to the JEV launcher, supporting an `agy` PATH entry without recursive launches.
- Orca's AGY Command is `/Users/lioncho/.local/bin/jev-agy`.
- Orca's AGY-specific PATH starts with `~/.config/jev-router/agy-bin`. Its `agy` symlink points to this checkout's `bin/jev-anti.mjs`. This also routes the host-backed chat adapter, which ignores Command overrides.
- Settings were applied through `settings.mutateAgentLaunch` and read back through `settings.get`. The previous scoped settings record is in `private/orca-agy-settings-before.json`.
- README covers both integration paths. Regression tests cover ACP flags, upstream selection, launcher self-recursion, and spawned ACP arguments.

## Verification

- Direct ACP initialization identified Antigravity 1.5.13. `session/new` listed `jev-router`, `session/set_model` accepted it, and a real prompt returned the JEV routing line followed by `JEV_ACP_OK` with `stopReason=end_turn`.
- A real `orca agent launch --agent antigravity --surface chat --model jev-router` created a structured chat. Its journal recorded a completed successful turn and `[Jev] routed this turn to gemini-3.8-flash-low (jev, confidence 1.00). JEV_ORCA_CHAT_OK`.
- Orca's live AGY model catalog now lists 12 models, including `Jev Router (auto)`.
- A real `orca agent launch --agent antigravity --surface terminal --model jev-router` showed Antigravity 1.5.13, the JEV routing line, and `JEV_ORCA_TERMINAL_OK`, then returned to the idle composer.
- Both smoke-test sessions were closed after evidence capture. Private evidence files are `private/chat-smoke.json` and `private/terminal-smoke.json`.
- Focused tests passed 41/41. Full `npm test` passed 302/302 with no skipped tests. Output is in `private/npm-test.log`.
- `git diff --check` passed.

The settings take effect in newly started AGY chats and terminals. The measured result is successful routing and response completion on AGY 1.5.13 for macOS. Comparative model quality and other hosts were not evaluated. The earlier 24-hour analyzer run sampled 50 of 225 eligible sessions, with no new outcome review or routing-policy changes in this issue.

Commit is the scoped commit containing this result, obtainable with `git log -1 -- issue/2026-11-20-agy-chat-terminal/result.md`.
