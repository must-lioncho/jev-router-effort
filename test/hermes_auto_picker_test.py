"""Hermes integration: hermes --run-module unittest discover -s test -p hermes_auto_picker_test.py."""
import importlib.util
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from agent.transports.codex import ResponsesApiTransport
from hermes_cli.codex_local_models import CODEX_URL, add_codex_local_picker_models
from hermes_cli.middleware import run_llm_execution_middleware
from hermes_cli.models_validate import validate_requested_model

AUTO = 'jev-router-auto'
SEED = 'gpt-6.2-sol'
CONFIG = {'codex_local_models': {AUTO: {'label': 'Jev Router Auto', 'wire_model': SEED}}}


class AutoPickerTests(unittest.TestCase):
    def test_picker_matches_the_session_alias_and_keeps_the_seed_off_the_menu_label(self):
        codex = {'slug': 'openai-codex', 'authenticated': True, 'models': [SEED]}
        foreign = {'slug': 'openai', 'authenticated': True, 'models': [SEED]}
        disconnected = {'slug': 'openai-codex', 'authenticated': False, 'models': []}
        with patch('hermes_cli.config.load_config_readonly', return_value=CONFIG):
            add_codex_local_picker_models([codex, foreign, disconnected])
            self.assertEqual(codex['models'], [AUTO, SEED])
            self.assertEqual(codex['model_labels'][AUTO], 'Jev Router Auto')
            self.assertFalse(codex['capabilities'][AUTO]['reasoning'])
            self.assertEqual(foreign['models'], [SEED])
            self.assertEqual(disconnected['models'], [])
            self.assertTrue(validate_requested_model(
                AUTO, 'openai-codex', base_url=CODEX_URL, api_mode='codex_responses')['accepted'])
            self.assertFalse(validate_requested_model(
                AUTO, 'openai-codex', base_url='https://example.com/codex',
                api_mode='codex_responses')['accepted'])

    def test_auto_routes_next_call_and_manual_selection_does_not(self):
        plugin_path = Path(__file__).resolve().parents[1] / 'src/hermes-plugin/__init__.py'
        spec = importlib.util.spec_from_file_location('jev_auto_picker_test_plugin', plugin_path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        callbacks = []
        context = SimpleNamespace(
            register_middleware=lambda _, callback: callbacks.append(callback),
            get_config=lambda _: AUTO,
        )
        selected = 'gpt-test-selected'
        catalog = [{'slug': SEED}, {'slug': selected, 'supported_reasoning_levels': [{'effort': 'high'}]}]
        manager = SimpleNamespace(_middleware={'llm_execution': callbacks})
        with patch('hermes_cli.config.load_config_readonly', return_value=CONFIG), \
                patch('hermes_cli.plugins._delivery_manager', return_value=manager), \
                patch.object(module, 'load_oauth_catalog', return_value=catalog), \
                patch.object(module, 'classify', return_value={'model': selected, 'effort': 'high'}) as classify:
            module.register(context)
            request = ResponsesApiTransport().build_kwargs(
                AUTO, [{'role': 'user', 'content': 'Hello'}], provider='openai-codex',
                base_url=CODEX_URL, is_codex_backend=True)
            self.assertEqual(request['model'], SEED)
            runtime = dict(provider='openai-codex', api_mode='codex_responses',
                           base_url=CODEX_URL, session_id='test')
            manual = run_llm_execution_middleware(request, lambda req: req, model=SEED, turn_id='1', **runtime)
            self.assertIs(manual, request)
            classify.assert_not_called()
            routed = run_llm_execution_middleware(request, lambda req: req, model=AUTO, turn_id='2', **runtime)
            self.assertEqual(routed['model'], selected)
            self.assertEqual(routed['reasoning']['effort'], 'high')
            self.assertEqual(request['model'], SEED)
            self.assertEqual(classify.call_args.args[0]['current'], SEED)
            classify.side_effect = TimeoutError
            fallback = run_llm_execution_middleware(request, lambda req: req, model=AUTO, turn_id='3', **runtime)
            self.assertIs(fallback, request)
