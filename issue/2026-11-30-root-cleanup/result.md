# Result

- Deleted `server.mjs` and `english_voice_tutor.html`: an untracked Gemini voice-tutor app unrelated to JEV Router. `server.mjs` also read `~/.gemini/oauth_creds.json` and served any path under the working directory. Both files are recoverable from the checkpoint ref in `directive.md`.
- Moved `Intend.md` and `DIRECTIVE.md` to `issue/2026-09-30-00-bootstrap/intend.md` and `directive.md` with `git mv`. Their history is kept.
- Updated references: `src/task-runtime.mjs:125` and `Analyzer/cli.mjs:210` (comments only), `docs/execution-safeguards.md` (2 places), `CLAUDE.md`, `AGENTS.md`, `CONTEXT.md` (allowlist and root rule), and the moved directive's link to its intent.
- Unchanged on purpose: historical text in older issue folders, the `reportedBy: "Intend.md incident review"` label in `Analyzer/lib/known-cases.mjs` and `docs/routing-evidence.md` (recorded evidence), `docs/story.html`, and the `'Intend.md'` example strings in `test/analyzer.test.mjs` (they test rejection of free-form citations and do not read a file).

## Verification

- `npm test`: 306 tests, 305 passed, 0 failed, 1 skipped.
- No remaining code or spec path points to the old root files.
