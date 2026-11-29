# Directive

- Hermes ACP picker: include profile-local Codex aliases (`codex_local_models`) with their labels.
- Shared plugin: optional `speed_models` setting maps an alias to a Codex service tier (`priority` or `ultrafast`). JEV then chooses only among catalog models that offer that tier and the request carries that tier. If no model offers the tier, the call keeps standard speed.
- Hermes auxiliary calls (title generation) use the alias seed model, not the alias name.
- Verify through the real `hermes acp` stdio path and the running gateway. Do not change Orca.
