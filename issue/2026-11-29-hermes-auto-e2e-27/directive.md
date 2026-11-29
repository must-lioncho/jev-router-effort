# Directive

- Transport: `hermes acp`, the same ACP protocol Orca Chat uses. One fresh session per case, run in sequence. Each case selects the picker value `openai-codex:<alias>` with `session/set_config_option`, then sends one prompt.
- Speed axis: picker aliases `jev-router-auto` (normal), `jev-router-auto-fast` (`priority`), `jev-router-auto-ultrafast` (`ultrafast`).
- Model × effort axis: nine prompts graded small/mid/large × low/med/high. With Auto, JEV picks the model and effort, so a prompt only states the intended cell. The realized cell is recorded and kept separate from pass/fail.
- Pass per case: turn ends with `end_turn`, the answer passes a deterministic check, a fresh JEV receipt exists, the routed model and effort are in the OAuth catalog, and the middleware log shows the alias's `service_tier`.
- Evidence: per-session receipts under `$TMPDIR/jev-claude`, the `jev-hermes routed` line in `~/.hermes/logs/agent.log`, and the ACP stop reason. Raw prompts and session IDs stay out of Git.
- Round 2 (Lion): decide whether the test cases or the router caused the all-`low` result. Replace the puzzle prompts with coding prompts graded by the tier guidance (`harness/cases.json`). Compare the end-to-end decisions with a direct classifier reference (`harness/layerA.mjs`). Attribute each case by Hermes session ID.
- No code changes. The Orca GUI was not clicked; ACP is the layer under it.
