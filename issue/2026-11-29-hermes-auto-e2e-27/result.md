# Result

**Verdict: the router works; the first test cases were the cause of the all-`low` result.** With reasoning-graded coding prompts, 27/27 ACP cases routed exactly as JEV decides when called directly, and medium and high effort both appeared.

## Method: two layers

- **Layer A (classifier reference).** `harness/layerA.mjs` calls the same Node code Hermes uses (`startHermesRouter` + `askJev`) without Hermes. It records JEV's raw answer next to the final decision. It uses the live OAuth catalog, seed `gpt-6.2-sol`, `currentEffort=medium` (profile default), and about 14k context tokens. Each prompt runs 3 times for the normal candidate set and 3 times for the ultrafast candidate set. The fast alias has the same candidate set as normal, because every listed model offers `priority`.
- **Layer B (end to end).** `harness/e2e27v2.py` drives `hermes acp`, the Orca Chat protocol. It runs 9 prompts × 3 speed aliases, one fresh session per case, in a temporary working directory. Each case is attributed by Hermes session ID: the session row in `state.db` (matched by cwd), then the receipt `hermes-<id>.json`, then the agent.log lines tagged with that ID.

Decision rule: if Layer A gives medium or high and Layer B gives low for the same prompt, the integration is broken. If both agree, the earlier result came from the prompts.

## Evidence

| Check | Result |
|---|---|
| Old prompts, Layer A (control) | 18/18 `low`. These match the first ACP run exactly, so the old prompts produced `low` at the classifier itself. |
| New prompts, Layer A stability | 53/54 repeats identical. One case varied: ultrafast terra-high picked 6.2-sol on 2 runs and 6.1-sol on 1, both with medium effort. |
| New prompts, Layer B = Layer A | **27/27** |
| Service tier per alias (normal none / fast `priority` / ultrafast `ultrafast`) | **27/27** |
| Tool continuations reuse one decision per turn | 27/27 (up to 7 calls per turn) |
| Turn completed with a correct answer | 27/27 after one rerun (see the infrastructure section) |

Routed choices for the normal and fast aliases (identical for both):

| Prompt | Routed | Reason |
|---|---|---|
| luna-low, luna-med | gpt-5.6-luna / low | jev |
| luna-high, terra-med, terra-high | gpt-5.6-terra / medium | jev |
| terra-low, sol-low | gpt-6.2-sol / low | low-confidence-no-downgrade |
| sol-med (zero-downtime migration) | gpt-5.6-sol / **high** | jev |
| sol-high (lock held across await) | gpt-5.6-sol / medium | jev |

Ultrafast restricts candidates to sol and astra models, so every case used 6.1-sol or 6.2-sol, with low, medium or high effort.

Realized model × effort cells: luna-low, terra-medium, sol-low, sol-medium, sol-high (5 of 9).

## Why 4 cells did not appear (policy, not defects)

- **luna-medium/high and terra-high.** Both JEV questions ask for the cheapest model and the lowest effort that can finish in one pass. When a task needs more reasoning, JEV moves to a stronger model rather than raising effort on a small model. Those cells conflict with the routing goal, so a prompt cannot target them reliably.
- **terra-low.** JEV chose terra/low with confidence below 0.3. The policy refuses a low-confidence downgrade from the seed (`low-confidence-no-downgrade`), so the seed gpt-6.2-sol/low was kept.
- **`jev/no-change` with a different model** (the open item from the first run) is explained. `decide()` compares tiers, not model names. 6.1-sol, 5.6-sol and 6.2-sol are all opus tier, so a version change inside that tier is labelled no-change.

## Harness and infrastructure issues

- **First-harness attribution flaw.** The first harness matched receipts by file modification time. Other Hermes sessions writing at the same time made 4 cases look wrong. Matching by session ID fixed all 4. The first run's conclusion still holds, because the Layer A control reproduces its 18 decisions.
- **sol-med took about 5.5 minutes in all three speeds.** Hermes loaded its `plan` skill and asked to write a file. The harness did not answer the edit-approval request, and Hermes denied it after a 300 s wait. This is a harness artifact. In Orca the user would see an approval prompt.
- **One turn was interrupted** ("Gateway shutting down") by a gateway restart outside this test. The rerun passed: gpt-5.6-sol/medium, the same as Layer A.

## Limits

These were single-turn prompts in a fresh session. Multi-turn sessions and the effect of large context on the downgrade rule were not tested. A receipt shows the middleware's choice; it does not prove which model the provider served. Confidence is a routing score, not a success probability. No routing change was made. `layerA.mjs` needs a local `catalog.json` from the account's OAuth catalog, which is not committed.
