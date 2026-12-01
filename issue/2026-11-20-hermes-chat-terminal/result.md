# Result

Hermes automatic model and effort selection is active in the default profile for native Orca Chat (ACP) and Terminal. The integration uses official profile-wide `llm_execution` middleware at the shared gateway, not launcher-only environment state. Currently supported inference boundary: visible account-catalog GPT models on Hermes's native Codex OAuth Responses transport; other providers remain native.

## Final corrections

- The pending regression test reproduced repeated classification attempts after a failure within the same turn. Added a lock-protected, bounded 128-entry failure cache keyed by session and turn. Continuations keep their current native request; a new user turn tries again.
- Tested that original tool output in a continuation is preserved, downstream runs exactly once per call, and the actual Hermes middleware chain does not swallow or duplicate execution.
- Normalized both package manifests to LF with Prettier; the previous CRLF whitespace warnings are gone. No dependency versions or unrelated manifest values changed.

## Verification after the final runtime edit

- `npm test`: 306 tests passed, zero failed/skipped. Includes package-file checks for required Hermes sources/documentation and Python-bytecode exclusions.
- `python3 -m unittest discover -s test -p 'hermes*plugin_test.py'`: five tests passed.
- `hermes --run-module unittest discover -s test -p hermes_host_middleware_test.py`: one actual-host-chain test passed, including successful rewriting, failure fallback, same-turn failure reuse and preservation of new tool output.
- `git diff --check`: passed with no output.
- `jev-hermes --install-only`: succeeded; native plugin listing read back `jev-hermes` enabled. Existing gateway was hot-reloaded, not restarted.
- Fresh `orca agent launch --agent hermes --surface chat`: completed with `JEV_HERMES_FINAL_CHAT_OK`; its exact Hermes session ID maps to a fresh decision receipt `gpt-5.6-luna`, effort `low`, reason `jev`.
- Fresh `orca agent launch --agent hermes --surface terminal`: screen showed `JEV_HERMES_FINAL_TERMINAL_OK` and the ready composer; its exact Hermes session ID maps to a fresh receipt `gpt-5.6-luna`, effort `low`, reason `jev`.
- Both replies were also read back from the canonical Hermes database in read-only mode and associated programmatically with their per-session receipts. This proves the selection/response path, not provider-side model attestation or comparative model quality.

## Evidence and boundaries

Full final test logs, Orca launch/read receipts and the session-to-decision mapping are retained in this issue's Git-ignored `private/` directory. Native UI labels still show the initial seed model, not necessarily the middleware-selected model. Images and auxiliary inference are not classified by this integration. Source, plugin symlink, PATH executable and package metadata are present; there is no separate new background service.

No commits, pushes, new schedules or modifications to other Hermes profiles were made. Existing unrelated HTML/server work is preserved. Final smoke-test chats/terminals were left available for inspection.
