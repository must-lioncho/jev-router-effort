# Verification

- Before: a fresh Codex app server sent `Accept-Encoding: zstd,gzip`, received a gzip catalog, and its `model/list` omitted JEV.
- After: real `jev-codex app-server` discovery on the same account returned only `jev-router` among JEV entries, with `priority` and `ultrafast` speed options. Standard is the default. All 306 tests passed. The Orca UI itself was not replayed.
