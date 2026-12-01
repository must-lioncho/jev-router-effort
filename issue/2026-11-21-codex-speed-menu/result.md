# Verification

- The catalog exposes one JEV picker row and advertises speeds supported by eligible account models. Standard remains the launch default. The legacy model ID is accepted but not listed.
- A mock upstream verified Standard → Ultrafast → Standard → Fast requests sharing the same router ID and conversation key, legacy alias handling, and the incompatible-request fallback. Focused tests passed 4/4 and `npm test` passed 306/306.
- The installed Orca UI was not replayed; an existing app-server process or cached catalog may require a refresh or a new session.
