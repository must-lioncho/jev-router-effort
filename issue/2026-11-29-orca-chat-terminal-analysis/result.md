# Result

The analysis is in [docs/research/2026-11-29-orca-chat-vs-terminal.md](../../docs/research/2026-11-29-orca-chat-vs-terminal.md).

Main finding: in Orca Chat, Orca owns the picker and session state instead of the native CLI. Each chat-only failure comes from that translation layer:
- Claude: Orca's `--add-dir` causes JEV's 409 checkpoint hold.
- Codex: Orca sends effort/speed combinations that upstream or the proxy rejects.
- Hermes: the Auto alias hides the speed picker, Orca's probe catalog has no Auto row, and the ACP viewer and gateway can run different code versions.

Analysis only; no code changed.
