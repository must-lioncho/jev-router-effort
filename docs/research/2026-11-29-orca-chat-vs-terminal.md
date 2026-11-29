# Orca Chat vs Terminal: Claude, Codex, Hermes system flow (2026-11-29)

## Main finding

In **Terminal**, Orca only hosts a PTY. The native CLI owns the UI, the model picker and session state, and JEV plugs into that CLI exactly as designed.

In **Chat**, Orca becomes the UI and the state owner. It translates its own picker into protocol parameters (Claude `stream-json` flags, Codex `app-server` turn parameters, Hermes ACP config options), caches model catalogs, and adds chat-only flags. JEV's extension points (`jev-router`, `effort=auto`, `jev-router-ultrafast`, `jev-router-auto`) were built for native pickers. Orca re-interprets them, and the chat-only flags change JEV's preconditions. That is where chat-only failures come from.

Last-turn outcome per Orca chat session, last 14 days (journal, read-only):

| Runtime | success | failure | cancellation | no turn |
|---|---|---|---|---|
| Claude | 89 | 4 | 1 | 17 |
| Codex | 53 | 12 | 1 | 28 |
| Hermes | 95 | 4 | 4 | 23 |

Orca settings: `agentCmdOverrides = {codex: jev-codex, claude: jev-claude}`. Hermes has **no** override, so Orca launches native `hermes`.

## 1. Claude

```mermaid
flowchart TB
  subgraph TERM["Orca Terminal"]
    T0["Terminal tab (PTY)"] --> T1["jev-claude --dangerously-skip-permissions"]
  end
  subgraph CHAT["Orca Chat"]
    C0["Chat tab"] --> C1["Orca Agents daemon"] --> C2["orca-provider-exec"]
    C2 --> C3["jev-claude --input-format stream-json --output-format stream-json<br/>--model=jev-router --effort=low<br/>--add-dir=orca/agent-session-attachments<br/>--add-dir=orca/chat-scratch/ID --chrome --resume=..."]
  end
  T1 --> W["bin/jev-claude.mjs<br/>executionWorkspace(args)<br/>start loopback proxy<br/>ANTHROPIC_BASE_URL + ANTHROPIC_CUSTOM_MODEL_OPTION=jev-router"]
  C3 --> W
  W -->|spawn| CC["claude CLI<br/>Terminal: interactive TUI<br/>Chat: stream-json over stdin/stdout"]
  CC -->|"POST /v1/messages"| P["src/proxy.mjs"]
  P --> TR["task-runtime<br/>checkpoint gate"]
  TR -->|"ok"| J["JEV classify<br/>tier + effort"]
  TR -->|"workspaceError + mutating complex task"| H["HTTP 409 jev_execution_held"]
  H -->|"Claude Code retries 10 times"| CC
  J --> A["api.anthropic.com"]
  A --> CC
  CC -->|"Chat: JSON events"| JR["Orca journal + chat UI"]
```

Chat-only structural differences:

1. **Checkpoint hold from Orca's `--add-dir`.** Orca Chat always adds `--add-dir` for `agent-session-attachments` and `chat-scratch`, both outside the workspace. `src/execution-workspace.mjs:25-27` then sets `workspaceError` for every chat session. When a turn is mutating and complex, `src/task-runtime.mjs:115-133` throws `Checkpoint required before execution: Additional writable directories outside the primary workspace are not checkpointed.` and returns HTTP 409. Claude Code treats 409 as retryable and retries 10 times before the turn fails. Journal: 3 chat sessions show this exact message, 4 sessions show `HTTP 409` retry loops. Terminal launches have no `--add-dir`, so the checkpoint is made normally.
2. **Orca injects `--chrome`.** Several chat sessions show `Browser extension is not connected`. Noise, not a turn failure.
3. **Orca-managed account** (`CLAUDE_CONFIG_DIR` under Orca's `claude-profiles`). 4 chat start failures on 2026-11-24/25: `This Claude account isn't signed in.`
4. **Process lifetime.** Chat processes are owned by the Orca daemon and are killed on Orca update/quit (`Claude stopped while this response was in progress`, `providerExited`). Chat resumes with `--resume` plus a leaf-UUID chain.

## 2. Codex

```mermaid
flowchart TB
  subgraph TERM["Orca Terminal"]
    T0["Terminal tab (PTY)"] --> T1["jev-codex --dangerously-bypass-approvals-and-sandbox"]
  end
  subgraph CHAT["Orca Chat"]
    C0["Chat tab + Orca picker<br/>options: model / effort / serviceTier"] --> C1["Orca Agents daemon"] --> C2["orca-provider-exec"]
    C2 --> C3["jev-codex -c hooks.state={all disabled} app-server"]
    CAT["Orca model-catalog cache<br/>agent-model-catalog.db"] -.-> C0
  end
  T1 --> W["src/codex-cli.mjs<br/>--no-daemon, start codex proxy<br/>model_provider=jev → 127.0.0.1:port<br/>default model jev-router, effort auto, service_tier default"]
  C3 --> W
  W -->|spawn| CX["codex<br/>Terminal: TUI, its own /model picker<br/>Chat: app-server JSON-RPC"]
  C1 -->|"thread/start, turn/start<br/>model, effort, serviceTier per turn"| CX
  CX -->|"GET /models"| P["src/codex-proxy.mjs<br/>addJevModel: inject jev-router, jev-router-ultrafast"]
  CX -->|"POST /responses"| P
  P --> J["JEV classify<br/>model + effort"]
  J --> U["chatgpt.com Codex Responses"]
  P -->|"ultrafast not supported"| E503["503 Jev routing failed<br/>Codex reconnects 5 times"]
  U --> CX
  CX -->|"Chat: notifications"| JR["Orca journal + chat UI"]
```

Chat-only structural differences:

1. **Orca owns model/effort/speed.** In Terminal the Codex TUI picks from the proxy catalog itself. In Chat, Orca stores `{model, effort, serviceTier}` and sends them on every turn.
   - Orca kept `effort: "auto"` after a switch to a concrete model. Upstream rejected it: `Invalid value: 'auto'` (11 failed turns, 2026-11-17/18; fixed in `issue/2026-11-18-codex-chat-auto-effort`).
   - `jev-router-ultrafast` plus Orca speed values returned `503 ... No compatible account models support Ultrafast`. Codex reconnected 5 times, then the turn failed (4 failures, 2026-11-21).
2. **Catalog cache.** Orca's chat picker comes from its own cached catalog, not live from the proxy at every open, so the picker can lag behind proxy changes.
3. **Hooks.** Orca disables Codex hooks via `-c hooks.state=...`; one chat showed `PostToolUse hook failed: hook timed out after 10s`.
4. **Orca-managed `CODEX_HOME`.** `This Codex account isn't signed in.` on 2026-11-26.

## 3. Hermes

```mermaid
flowchart TB
  subgraph TERM["Orca Terminal"]
    T0["Terminal tab (PTY)"] --> T1["hermes --yolo (native, no Orca override)"]
    T1 --> TUI["Hermes TUI"]
  end
  subgraph CHAT["Orca Chat"]
    C0["Chat tab + Orca picker"] --> C1["Orca Agents daemon"] --> C2["hermes acp (ACP stdio)<br/>new process per chat"]
    C2 --> V["GatewayACPAgent = viewer<br/>builds picker: model_catalog.build_model_state<br/>speed option only if model_supports_fast_mode(model)"]
    CAT["Orca catalog cache<br/>probe list (no Auto row)<br/>live-session list (has Auto row)"] -.-> C0
  end
  TUI -->|"tui_gateway websocket"| G
  V -->|"gateway RPC: session.create, prompt.submit,<br/>session.mutate model, config.set fast"| G["Hermes gateway (one long-lived process)<br/>shared by chat + terminal + profiles<br/>code loaded at gateway start"]
  G --> AG["AIAgent run"]
  AG --> MW["llm_execution middleware<br/>jev-hermes plugin<br/>routes only when model == jev-router-auto"]
  MW -->|"router.lock held during classify"| N["node src/hermes-worker.mjs<br/>timeout 25 s"]
  N --> MW
  MW --> CO["Codex OAuth Responses<br/>wire seed gpt-6.2-sol"]
  CO --> AG
  MW -.->|"receipt only in gateway stderr / tmp status"| R["[jev-hermes] model · effort"]
```

Chat-only structural differences:

1. **Two processes, two code lifetimes.** The ACP viewer is spawned per chat and loads current source. The gateway is long-lived and loads code once. The picker is built in the viewer; the model switch is validated and executed in the gateway. A Hermes source change can show in the chat picker while the gateway still runs old code until it restarts.
2. **Orca catalog cache.** Orca holds two Hermes catalogs: a `probe` list (31 models, no Jev row) and a `live-session` list (36 models, includes `openai-codex:jev-router-auto`). Before a live session answers, the picker can show the probe list, so **Auto is missing**. All Hermes rows have `efforts: []`, `effortsKnown: false`, so Orca cannot show a per-model effort list.
3. **Speed picker disappears with Auto.** `acp_adapter/gateway_session_meta.py::session_config_options` shows the Service tier option only when `model_supports_fast_mode(model)` is true. That check matches `gpt-*` prefixes. The alias `jev-router-auto` does not match, so selecting Auto hides the speed (Ultrafast) control. This matches Lion's report "Auto can't be selected, no Ultrafast speed control".
4. **Routing only for the Auto alias.** The plugin's `model_id` gate routes only when the session model is `jev-router-auto`. The latest chat session used `openai-codex:gpt-5.6-luna-900k`, so JEV correctly did nothing there.
5. **No visible routing line.** Claude and Codex show `[Jev] routed ...` in the stream. Hermes writes the receipt to gateway stderr and a tmp status file only, and the chat UI shows the seed model. Correct routing looks like "nothing happened".
6. **Shared lock (risk, not measured).** The plugin holds `router.lock` while the classifier subprocess runs (up to 25 s). All new Codex turns in the shared gateway (chat, terminal, other profiles via `multiplex_profiles: true`) wait on it.
7. **Failures on 2026-11-26** were `Codex token refresh failed: Your session has ended.` (account, both surfaces), not chat structure.

## Comparison

| | Claude | Codex | Hermes |
|---|---|---|---|
| Terminal process | PTY → `jev-claude` → `claude` TUI | PTY → `jev-codex` → `codex` TUI | PTY → native `hermes` TUI → gateway |
| Chat protocol | `stream-json` stdin/stdout | `app-server` JSON-RPC | ACP stdio → gateway RPC |
| JEV insertion | loopback proxy (per process) | loopback proxy (per process) | gateway middleware (shared) |
| Picker owner in Chat | Orca → CLI flags | Orca → per-turn params | Orca cache + ACP viewer → gateway |
| Main chat-only failure | 409 checkpoint hold from Orca `--add-dir` | Orca sends invalid effort/speed combos | Auto row/speed option missing; stale catalog; version skew |

## Recommended fixes (not applied)

1. Claude: treat Orca-owned directories under `ORCA_USER_DATA_PATH` (`agent-session-attachments`, `chat-scratch`) as non-workspace scratch in `executionWorkspace`, and return a hold that Claude Code does not retry 10 times. Needs a decision, because these directories are writable.
2. Hermes: resolve the `jev-router-auto` alias to its `wire_model` before `model_supports_fast_mode`, so the speed option stays for Auto; publish an effort list for the alias.
3. Codex: when Ultrafast is unavailable, fall back to standard speed with a notice instead of 503, which triggers 5 reconnects.
4. Hermes: report gateway code version vs. installed source so version skew is visible.

## Limits

Process trees were observed for running Claude and Codex chats. No Hermes ACP process was running, so the Hermes chat flow is from source plus the journal and gateway logs. Terminal sessions are not in Orca's chat journal, so terminal failure rates are not measured; "terminal works" is Lion's report.
