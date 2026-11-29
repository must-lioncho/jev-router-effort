# Result

The Hermes chat picker (ACP) lists Jev Router Auto, Jev Router Auto · Fast and Jev Router Auto · Ultrafast at the top of ChatGPT or Codex Subscription. All three were selected and prompted through `hermes acp` against the restarted gateway.

## Evidence (2026-11-29, gateway receipts in `~/.hermes/logs/agent.log`)

- Auto: routed `gpt-5.6-luna`, effort `low`, no service tier.
- Fast: routed `gpt-5.6-luna` (and `gpt-5.6-terra` on another turn), service tier `priority`.
- Ultrafast: routed `gpt-6.1-sol`, effort `low`, service tier `ultrafast`. Only models whose catalog lists `ultrafast` were offered to JEV.
- Title generation used `gpt-6.2-sol` after the auxiliary fix; before it, every alias turn logged HTTP 400 for the alias name.
- Plugin tests: 6 passed (one new speed-alias test). Hermes ACP adapter tests: 454 passed, 1 pre-existing failure. Auxiliary tests: 32 failures, identical with and without the change.

## Limits

- Orca UI was not driven; evidence is the ACP protocol Orca uses.
- Orca shows effort choices only for the current model; other rows show no effort list. This is Orca behavior.
- The service tier sent was observed in the plugin receipt, not in a provider response field.

## Deployment state

- Hermes local branch `local/codex-subscription-picker`: `2858fd5d79a` (ACP picker), auxiliary fix commit after it. Not pushed.
- `~/.hermes/config.yaml`: two aliases and `plugins.entries.jev-hermes.settings.speed_models`.
- The gateway is now a launchd service (`~/Library/LaunchAgents/ai.hermes.gateway.plist`, RunAtLoad and KeepAlive), created by `hermes gateway start`. Before, it ran as an unmanaged one-off job. `hermes gateway uninstall` removes the service.
- Plugin source under `src/hermes-plugin` and `src/hermes-codex-plugin` was already untracked before this issue and stays uncommitted, as in the earlier picker issue. A pre-edit copy is in the session scratchpad.
