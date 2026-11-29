# Result

**Pipeline: 27/27 pass. Routing coverage: 3 of 9 target model × effort cells were realized; the router chose `low` effort in every case.**

All 27 ACP cases ended with `end_turn`, passed the deterministic answer check, wrote a fresh JEV receipt, and logged no "Routing unavailable" fallback. The middleware log shows the service tier each alias requires: none for normal, `priority` for fast, and `ultrafast` for ultrafast.

## Routed model and effort (from JEV receipts)

| Speed alias | Routed choices (9 prompts) | Reason | Confidence range |
|---|---|---|---|
| `jev-router-auto` (normal) | gpt-5.6-luna/low ×8, gpt-5.6-terra/low ×1 (mid-high) | jev | 0.39–0.81 |
| `jev-router-auto-fast` (priority) | gpt-5.6-luna/low ×8, gpt-5.6-terra/low ×1 (mid-high) | jev | 0.37–0.83 |
| `jev-router-auto-ultrafast` | gpt-6.1-sol/low ×9 | jev/no-change | 0.60–0.90 |

Wall time per case was 3.5–8.4 s. The prompts were short, so these times do not compare speed tiers.

## Findings

1. **The effort axis was not exercised.** JEV chose `low` for all 27 prompts, including the LRU cache and the CRT puzzle. All answers were still correct, so this run shows no quality failure. It also gives no evidence for `medium` or `high` routing. Under the maintenance contract, insufficient evidence keeps the existing routing, so no policy change was made.
2. **The model axis was partly exercised.** Three models appeared: luna, terra (one case per tier), and 6.1-sol (ultrafast only).
3. **Ultrafast limits the candidate list.** The catalog offers `ultrafast` only for gpt-6.2-sol, gpt-6.2-astra, gpt-6.1-sol and gpt-6-astra. Luna and terra cannot appear under that alias. This is the designed behavior.
4. **Unexplained label:** every ultrafast receipt says `jev/no-change` but records gpt-6.1-sol, while the picker seed is gpt-6.2-sol. Not investigated.

## Limits

The Orca GUI was not clicked; the test drove the same ACP calls that Orca Chat makes. A receipt shows what the middleware selected. It does not prove which model the provider served. Confidence values are routing scores, not success probabilities.
