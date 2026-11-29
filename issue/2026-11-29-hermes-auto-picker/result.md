# Result

The default Hermes profile now offers **Jev Router Auto** at the top of **/model → ChatGPT or Codex Subscription**. The setting is opt-in per session via the picker; Hermes's existing global toggle is also available. The profile's default model was not changed. In this profile the JEV middleware now routes only the Auto selection; explicit models are fixed. Profiles not configured for selector mode retain the existing middleware behavior.

The alias never goes to Codex as a model name on the native OAuth Responses path. Hermes uses `gpt-6.2-sol` as the concrete seed, then JEV can change model and effort within the authenticated catalog. If routing is unavailable, the seed is used. This option is not for the Codex app-server runtime.

## Evidence

- New installed Hermes TUI after a guarded gateway restart: the Auto row appeared first, selected directly without a manual effort step, and the session switched to `jev-router-auto`.
- A harmless test message returned the exact expected reply. A fresh receipt for that same session recorded `gpt-5.6-luna` with `low` effort, different from the seed; the assistant reply was also verified in the local Hermes database.
- Two new integration checks passed: authenticated Codex-only picker/validation and real transport + middleware chain with Auto, fixed-model bypass, and classification failure. Existing shared-plugin tests: five passed. Existing installed-host chain test: one passed. Hermes switch and generated contract checks: eight passed. JEV Node suite: 305 passed, one skipped, zero failed.
- The 24-hour analyzer inventoried 138 eligible sessions and sampled 32 (23.2%); no Antigravity files, no outcomes adjudicated for this UI integration, and no policy or comparative quality claim.

## Local deployment and recovery

- Installed Hermes source commit: `dbd8e0e2d64`, kept under `local/codex-subscription-picker`. It is local, not published. A future Hermes update can replace the local build or checkout.
- The default profile uses `codex_local_models.jev-router-auto` and `plugins.entries.jev-hermes.settings.model_id`. The plugin is already symlinked to this checkout; its pre-existing untracked source was not staged with this issue. Its scoped change is the `model_id` gate in `register()`.
- Pre-edit checkpoints verified: router `0c3cf5c9928f`, Hermes host `e2439786acf9`. Ignored files were outside checkpoint coverage; no recovery or destructive operation was performed.
