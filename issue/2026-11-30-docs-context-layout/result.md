# Result

- Added `CONTEXT.md`: context allowlist, exclude list (`docs/research/`, `docs/assets/`, closed issues and others), document placement table, the 1:1 spec rule (`docs/spec/<code path>.md`) and a pending migration table.
- `AGENTS.md` and `CLAUDE.md` now point to `CONTEXT.md` for context loading and document placement.
- Moved 13 task documents from the root into dated issue folders with `git mv` (history kept), renamed to `intend.md` / `directive.md` / `result.md`, and fixed their cross-links:
  - `issue/2026-09-28-agy-native-routing/` ← `intend.ind.py` (docstring converted to Markdown), `DROP_REPORT.md`
  - `issue/2026-09-29-agy-image/` ← `Intend-agy-image.md`, `DIRECTIVE-agy-image.md`, `DROP_REPORT_AGY_IMAGE.md`
  - `issue/2026-09-29-glm-latency/` ← `Intend-glm.md`, `DIRECTIVE-glm.md`, `DROP_REPORT_GLM_LATENCY.md`
  - `issue/2026-09-29-image-bench/` ← `Intend-image-bench.md`, `DIRECTIVE-image-bench.md`, `BENCH_IMAGE.md`
  - `issue/2026-09-29-image-skip/` ← `Intend-image-skip.md`, `DIRECTIVE-image-skip.md`
- Moved `docs/AGY-Claude-Codex-routing-research.md` to `docs/research/2026-09-28-agy-claude-codex-routing.md` and fixed its link to the moved drop report.
- Committed the Orca chat/terminal research at `docs/research/2026-11-29-orca-chat-vs-terminal.md`. `issue/2026-11-29-orca-chat-terminal-analysis/result.md` now links to it instead of repeating it.

## Not done (pending, listed in `CONTEXT.md`)

Moving the existing specs into `docs/spec/`, the guides into `docs/guide/` and the root PNGs into `docs/assets/` changes paths referenced by `package.json`, `README.md`, a test and `bin/jev-maintain.mjs`. Another session had uncommitted edits in `package.json` and `README.md`, so these moves wait until that work is committed.

## Verification

- `npm test`: 306 tests, 305 passed, 0 failed, 1 skipped.
- No code, test or doc outside the moved files references the old file names (grep, excluding `node_modules`, `.git`, `Analyzer/private`).
