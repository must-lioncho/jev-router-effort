# Verification

- Two incident turns failed with HTTP 503. No routing-quality labels or policy changes were inferred. The 24-hour evidence scan found 236 distinct sessions, 229 eligible, and sampled 50; this fix uses the direct error records, not sample-wide quality claims.
- Focused checks passed 4/4; full `npm test` passed 306/306. The regression verifies standard-tier forwarding and the SSE fallback notice without changing the Lite request format.
- Local `jev-codex exec` with the Ultrafast alias returned `OK` on Codex v0.171.0. The metadata warning still appeared. Orca chat was not retested, and response time and model quality were not evaluated.
