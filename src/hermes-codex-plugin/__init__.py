"""Official execution middleware; OAuth stays inside Hermes, not the JEV bridge."""
from collections import OrderedDict
from copy import deepcopy
import json
import os
from threading import RLock
from urllib.parse import urlparse
from urllib.request import Request, urlopen


class OAuthRouter:
    def __init__(self, catalog_loader, classify):
        self.catalog_loader = catalog_loader
        self.classify = classify
        self.catalog = None
        self.turns = OrderedDict()
        self.lock = RLock()

    def execute(self, request, next_call, jev_speed=None, **context):
        # jev_speed: a Codex service tier id ('priority' or 'ultrafast') chosen by a picker alias.
        # Candidates narrow to models offering that tier; with none, the call runs at standard speed.
        # Execution middleware intentionally stops the process on a scope violation.
        # Hermes fails open on ordinary Exception; SystemExit cannot leak a foreign call.
        target = urlparse(context.get('base_url') or '')
        if (context.get('provider') != 'openai-codex' or
                context.get('api_mode') != 'codex_responses' or
                target.scheme != 'https' or target.netloc != 'chatgpt.com' or
                target.path.rstrip('/') != '/backend-api/codex'):
            raise SystemExit('[jev-hermes-codex] Refusing a non-Codex-OAuth runtime.')
        try:
            with self.lock:
                if self.catalog is None:
                    self.catalog = self.catalog_loader()
                allowed = {m['slug']: m for m in self.catalog if
                           str(m.get('slug', '')).startswith('gpt-') and
                           m.get('visibility') not in ('hide', 'hidden')}
                current = request.get('model')
                if current not in allowed:
                    raise ValueError('Current model is absent from the OAuth catalog.')
                catalog = self.catalog
                if jev_speed:
                    fast = {slug: m for slug, m in allowed.items() if jev_speed in
                            {t.get('id') for t in m.get('service_tiers') or [] if isinstance(t, dict)}}
                    if fast:
                        allowed = fast
                        catalog = [m for m in self.catalog if m.get('slug') in fast]
                        if current not in allowed:
                            current = next(iter(allowed))
                    else:
                        jev_speed = None
                key = (context.get('session_id'), context.get('turn_id'))
                if not all(key):
                    raise ValueError('Hermes did not supply session/turn identity.')
                if key not in self.turns:
                    messages = request.get('input') or request.get('messages') or []
                    user = next((m for m in reversed(messages) if m.get('role') == 'user'), {})
                    content = user.get('content', '')
                    if isinstance(content, list):
                        content = '\n'.join(p.get('text', '') for p in content
                                            if p.get('type') in ('text', 'input_text'))
                    decision = self.classify({'prompt': str(content), 'current': current,
                        'sessionId': key[0], 'turnId': key[1],
                        'currentEffort': (request.get('reasoning') or {}).get('effort'),
                        'contextTokens': len(json.dumps(messages, ensure_ascii=False)) // 4,
                        'models': catalog})
                    selected = allowed.get(decision.get('model'))
                    if not selected:
                        raise ValueError('JEV returned a model outside the OAuth catalog.')
                    effort = decision.get('effort')
                    supported = [level.get('effort') for level in selected.get('supported_reasoning_levels', [])]
                    if effort is not None and effort not in supported:
                        raise ValueError('JEV returned an unsupported effort.')
                    self.turns[key] = decision
                    if len(self.turns) > 128:
                        self.turns.popitem(last=False)
                decision = self.turns[key]
                effective = deepcopy(request)
                effective['model'] = decision['model']
                effective['reasoning'] = dict(effective.get('reasoning') or {})
                if decision.get('effort') is None:
                    effective['reasoning'].pop('effort', None)
                else:
                    effective['reasoning']['effort'] = decision['effort']
                if jev_speed:
                    effective['service_tier'] = jev_speed
        except Exception:
            # Do not print provider exceptions, headers, prompts or credentials.
            raise SystemExit('[jev-hermes-codex] Routing/catalog validation failed; no provider call was made.')
        return next_call(effective)


def load_oauth_catalog():
    import httpx
    from hermes_cli.auth import resolve_codex_runtime_credentials
    credentials = resolve_codex_runtime_credentials(refresh_if_expiring=True)
    if credentials.get('auth_mode') != 'chatgpt':
        raise ValueError('Codex OAuth login is required.')
    response = httpx.get('https://chatgpt.com/backend-api/codex/models?client_version=1.0.0',
                        headers={'Authorization': 'Bearer ' + credentials['api_key']}, timeout=15,
                        follow_redirects=False)
    response.raise_for_status()
    return response.json()['models']


def register(ctx):
    url = os.environ.get('JEV_HERMES_CODEX_URL', '')
    token = os.environ.get('JEV_HERMES_CODEX_TOKEN', '')
    if not url or not token:
        return  # Installing/enabling this plugin does not change ordinary Hermes sessions.
    endpoint = urlparse(url)
    if endpoint.scheme != 'http' or endpoint.hostname != '127.0.0.1' or endpoint.path != '/route':
        raise ValueError('JEV bridge must be on the loopback interface.')

    def classify(payload):
        request = Request(url, data=json.dumps(payload).encode(), method='POST', headers={
            'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
        with urlopen(request, timeout=20) as response:
            return json.load(response)

    router = OAuthRouter(load_oauth_catalog, classify)
    ctx.register_middleware('llm_execution', router.execute)
