# Hermes: automatic model and reasoning effort

## Enable once, use both surfaces

Requires Node.js 20.12+, a current Hermes installation with `llm_execution` plugin middleware,
Hermes's Codex OAuth login, and a JEV key (environment, `~/.jev-router.env`,
`~/.jev-claude.env`, or macOS Keychain service `typesafe-ai-api`).

```sh
npm link
jev-hermes --install-only
# Either launcher or the original Hermes command now works:
jev-hermes
hermes
jev-hermes acp
```

The installer creates a collision-checked symlink to this package's plugin in the active
`HERMES_HOME/plugins/jev-hermes` and enables it with Hermes's native plugin manager. This is
**profile-wide automatic routing**, not a launcher-environment override. It applies to native
Orca Hermes Chat (ACP), classic terminal REPL, and TUI requests in that profile. Other profiles
are not modified. Enabling the plugin hot-reloads a running modern Hermes gateway without
restarting existing conversations; older hosts that cannot reload need their gateway restarted
before the middleware is active. Confirm a real decision receipt, not just an enabled setting.

No Orca executable override, PATH shim, separate provider proxy, auth-file change, or new
background service is needed. Existing Orca Hermes Chat/Terminal launch commands remain native.
`jev-hermes` forwards native arguments; `--profile` and plugin-bypassing modes are refused by
that launcher. To target another home deliberately, set `HERMES_HOME` before installation.

## Routing boundary

- Currently routes **Codex OAuth GPT models** on Hermes's official HTTPS Codex Responses
  transport only. Other providers and transports keep native behavior; this is not automatic
  switching between providers. Auxiliary inference uses Hermes's own configured routes.
- Hermes resolves OAuth and fetches the authenticated account catalog in-process. Tokens are
  never included in routing payloads. The Node subprocess receives allowlisted environment
  fields, JEV credentials, bounded user text and account model metadata—not provider secrets,
  the system prompt, tool outputs or conversation history. Only latest-turn text is sent to JEV;
  images remain in Hermes's original request and are not described for this router.
- Catalog eligibility and per-model effort support are validated. Public-API availability flags
  are not interpreted as Codex subscription ineligibility. No model IDs are fabricated.
- Each new `(session_id, turn_id)` selects once. Tool continuations and retries reuse the same
  model/effort; sessions remain separate. The in-memory decision cache is bounded to 128 turns.
- Existing JEV confidence/cache-rebuild policy remains in force. This change adds no model-quality
  rankings or measured task-success claims.
- `/model` and `/reasoning` set native seeds, **not fixed pins while the plugin is enabled**.
  Disable the plugin for fixed native choices. Classifier/catalog/transport failures preserve
  the original Hermes request and log a warning; they never terminate the shared gateway.
  Classification subprocess timeout is 25 seconds; catalog retrieval timeout is 15 seconds.
  Failed decisions are remembered for that session/turn (bounded to 128 entries), so tool
  continuations do not repeat a failed classification. The next user turn tries again.

## Receipts and the UI

A valid answer alone does not prove routing. The middleware logs a prompt-free receipt:

```text
[jev-hermes] gpt-5.6-luna · effort=low · jev
```

The shared gateway owns this log; it is not necessarily shown as a chat message or inside the
terminal. Per-session decision receipts use the existing private `src/status.mjs` store under
`os.tmpdir()/jev-claude`, keyed as `hermes-<Hermes session ID>`. They contain only routing fields,
confidence and timestamps. `readStatus()` sanitizes identifiers and returns the latest receipt
plus bounded history. Native status bars/model pickers may still show the initial model seed;
they do not display the effective middleware-selected model. The receipt is authoritative for
selection, not a provider-side model attestation.

## Disable / re-enable

```sh
hermes plugins disable jev-hermes
hermes plugins enable jev-hermes --no-allow-tool-override
```

These are native profile plugin settings. Installation does not replace Hermes files or change
other plugins' tool permissions. Existing experimental `jev-hermes-codex` source remains separate;
its launcher-only process-bound behavior is not the shared ACP/TUI integration described here.

## Verify

```sh
npm test
python3 -m unittest discover -s test -p 'hermes*plugin_test.py'
hermes --run-module unittest discover -s test -p hermes_host_middleware_test.py
```

The last command runs through the **installed Hermes middleware chain**, exercising rewriting,
single downstream execution and failure fallback. Live Orca Chat and Terminal smoke evidence
is recorded in `issue/2026-11-20-hermes-chat-terminal/result.md`; private session handles and
receipts stay outside the distributable package. Packaging tests check source files and exclude
Python bytecode.
