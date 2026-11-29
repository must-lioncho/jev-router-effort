"""27-case ACP e2e: 9 prompts (3 model tiers x 3 effort tiers) x 3 speed aliases.
Drives `hermes acp` (the Orca Chat transport), one fresh session per case, sequential."""
import json, subprocess, threading, queue, os, time, glob, sys

S = os.path.dirname(os.path.abspath(__file__))
import tempfile
CWD = tempfile.mkdtemp(prefix='jev-e2e-')
RECEIPTS = os.path.join(os.environ.get('NODE_TMP', ''), 'jev-claude')
AGENT_LOG = os.path.expanduser('~/.hermes/logs/agent.log')

# Target cell -> prompt + deterministic check. Targets describe intent only; JEV decides.
_C = json.load(open(os.path.join(S, os.environ.get('CASES', 'cases.json'))))
PROMPTS = [(c['id'], c['prompt'], (lambda ks: lambda t: all(k.lower() in t.lower() for k in ks))(c.get('check', []))) for c in _C]
SPEEDS = [('normal', 'jev-router-auto', None), ('fast', 'jev-router-auto-fast', 'priority'),
          ('ultrafast', 'jev-router-auto-ultrafast', 'ultrafast')]

p = subprocess.Popen(['hermes', 'acp'], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                     stderr=open(os.path.join(S, 'acp_err.log'), 'w'), text=True, cwd=CWD)
q = queue.Queue()
threading.Thread(target=lambda: [q.put(l) for l in p.stdout], daemon=True).start()
i = 0
chunks = []

def call(method, params, timeout=300):
    global i
    i += 1
    p.stdin.write(json.dumps({'jsonrpc': '2.0', 'id': i, 'method': method, 'params': params}) + '\n'); p.stdin.flush()
    deadline = time.time() + timeout
    while True:
        msg = json.loads(q.get(timeout=max(1, deadline - time.time())))
        if msg.get('id') == i and 'method' not in msg:
            return msg
        if 'method' in msg and 'id' in msg:  # permission/tool requests: refuse
            p.stdin.write(json.dumps({'jsonrpc': '2.0', 'id': msg['id'], 'result': {'outcome': {'outcome': 'cancelled'}}}) + '\n'); p.stdin.flush()
        elif msg.get('method') == 'session/update':
            u = msg['params']['update']
            if u.get('sessionUpdate') == 'agent_message_chunk':
                chunks.append(u.get('content', {}).get('text', ''))

def snapshot():
    return {f: os.path.getmtime(f) for f in glob.glob(os.path.join(RECEIPTS, 'hermes-*.json'))}

call('initialize', {'protocolVersion': 1, 'clientCapabilities': {'fs': {'readTextFile': False, 'writeTextFile': False}, 'terminal': False}})
only = sys.argv[1:]  # optional case filter
results = []
for speed, alias, tier in SPEEDS:
    for name, prompt, check in PROMPTS:
        case = f'{speed}/{name}'
        if only and case not in only:
            continue
        before = snapshot(); log_off = os.path.getsize(AGENT_LOG)
        chunks.clear(); t0 = time.time(); err = None; stop = None
        try:
            sid = call('session/new', {'cwd': CWD, 'mcpServers': []})['result']['sessionId']
            r = call('session/set_config_option', {'sessionId': sid, 'configId': 'model', 'value': 'openai-codex:' + alias})
            if r.get('error'): err = 'set_model: ' + json.dumps(r['error'])[:200]
            r = call('session/prompt', {'sessionId': sid, 'prompt': [{'type': 'text', 'text': prompt}]}, timeout=600)
            stop = (r.get('result') or {}).get('stopReason'); err = err or (json.dumps(r['error'])[:300] if r.get('error') else None)
        except Exception as e:
            err = f'{type(e).__name__}: {e}'
        dt = round(time.time() - t0, 1)
        time.sleep(0.5)
        after = snapshot()
        changed = [f for f, m in after.items() if before.get(f) != m]
        receipt = None
        if changed:
            st = json.load(open(max(changed, key=lambda f: after[f])))
            d = st.get('decision') or st
            receipt = {k: d.get(k) for k in ('model', 'effort', 'reason', 'confidence')}
        with open(AGENT_LOG, errors='replace') as fh:
            fh.seek(log_off); new = fh.read()
        routed = [l for l in new.splitlines() if 'jev-hermes routed' in l]
        unavailable = 'Routing unavailable' in new
        text = ''.join(chunks).strip()
        res = dict(case=case, alias=alias, want_tier=tier, seconds=dt, stop=stop, error=err,
                   answer_ok=bool(text) and check(text), answer=text[:160], receipt=receipt,
                   log=routed[-1].split('jev-hermes routed ', 1)[-1] if routed else None,
                   routing_unavailable=unavailable, receipts_changed=len(changed))
        results.append(res)
        print(json.dumps(res, ensure_ascii=False), flush=True)
        json.dump(results, open(os.path.join(S, os.environ.get('OUT', 'e2e27_results.json')), 'w'), indent=1, ensure_ascii=False)
p.terminate()
