"""Profile-wide Codex routing for native Hermes ACP, CLI and TUI owners."""
from collections import OrderedDict
import importlib.util
import json
import logging
import os
from pathlib import Path
import shutil
import subprocess
import sys

_ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location('jev_oauth_router', _ROOT / 'hermes-codex-plugin/__init__.py')
assert _spec is not None and _spec.loader is not None
_oauth = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_oauth)
load_oauth_catalog = _oauth.load_oauth_catalog


def classify(payload):
    node = shutil.which('node')
    if not node:
        raise RuntimeError('Node.js is required by JEV routing.')
    env = {key: value for key, value in os.environ.items() if key in {
        'PATH', 'HOME', 'USERPROFILE', 'USER', 'LOGNAME', 'LANG', 'LC_ALL',
        'TMPDIR', 'TEMP', 'TMP', 'SYSTEMROOT', 'SystemRoot', 'WINDIR',
        'JEV_API_KEY', 'TYPESAFE_API_KEY'}}
    result = subprocess.run([node, str(_ROOT / 'hermes-worker.mjs')],
                            input=json.dumps(payload), text=True, capture_output=True,
                            timeout=25, check=True, env=env)
    decision = json.loads(result.stdout)
    # Receipt contains only model/effort, never the prompt, credentials or child stderr.
    print(f"[jev-hermes] {decision['model']} · effort={decision.get('effort') or 'default'} · "
          f"candidates={len(payload.get('models') or [])} · "
          f"{decision.get('reason', 'jev')}", file=sys.stderr, flush=True)
    return decision


def register(ctx):
    router = _oauth.OAuthRouter(load_oauth_catalog, classify)
    failed_turns = OrderedDict()

    def execute(request, next_call, **context):
        # This plugin does not change providers or route auxiliary calls.
        if context.get('provider') != 'openai-codex':
            return next_call(request)
        # Installed hosts can opt into a selectable Auto mode. Keep profile-wide
        # routing as the default on older hosts without an exposed model selector.
        get_config = getattr(ctx, 'get_config', None)
        model_id = get_config('model_id') if get_config else None
        # Optional speed aliases, e.g. {'jev-router-auto-ultrafast': 'ultrafast'}.
        speed_models = (get_config('speed_models') if get_config else None) or {}
        speed = speed_models.get(context.get('model')) if isinstance(speed_models, dict) else None
        if speed not in (None, 'priority', 'ultrafast'):
            speed = None
        if model_id and context.get('model') != model_id and not speed:
            return next_call(request)
        key = (context.get('session_id'), context.get('turn_id'))
        with router.lock:
            effective = request
            if key not in failed_turns:
                try:
                    effective = router.execute(request, lambda value: value, jev_speed=speed, **context)
                    # Receipt in agent.log: routed model/effort/tier only, never prompt or credentials.
                    receipt = {'alias': context.get('model'), 'model': effective.get('model'),
                               'effort': (effective.get('reasoning') or {}).get('effort'),
                               'service_tier': effective.get('service_tier')}
                    logging.getLogger('hermes.plugins.jev-hermes').info('jev-hermes routed %s', receipt)
                    receipt_path = os.environ.get('JEV_HERMES_RECEIPT')
                    if receipt_path:  # Opt-in JSONL for E2E checks.
                        with open(receipt_path, 'a', encoding='utf-8') as handle:
                            handle.write(json.dumps(receipt) + '\n')
                except SystemExit:
                    # Never terminate the shared gateway or retry classification on every tool call.
                    # Each continuation keeps its own complete native request, not a cached payload.
                    if all(key):
                        failed_turns[key] = True
                        if len(failed_turns) > 128:
                            failed_turns.popitem(last=False)
                    print('[jev-hermes] Routing unavailable; retaining native model/effort.',
                          file=sys.stderr, flush=True)
        return next_call(effective)

    ctx.register_middleware('llm_execution', execute)
