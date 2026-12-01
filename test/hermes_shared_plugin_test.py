import importlib.util
import os
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]


class SharedPluginTests(unittest.TestCase):
    def load_plugin(self):
        path = ROOT / 'src/hermes-plugin/__init__.py'
        self.assertTrue(path.exists(), 'Shared gateway routing plugin is missing')
        spec = importlib.util.spec_from_file_location('jev_shared_plugin', path)
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_registers_without_launcher_env_and_routes_both_surfaces(self):
        plugin = self.load_plugin()
        models = [{'slug': 'gpt-test', 'supported_reasoning_levels': [{'effort': 'high'}]}]
        callbacks = []

        class Context:
            def register_middleware(self, name, callback):
                self_name = name
                assert self_name == 'llm_execution'
                callbacks.append(callback)

        classified, sent = [], []
        with patch.dict(os.environ, {}, clear=True), \
                patch.object(plugin, 'load_oauth_catalog', return_value=models), \
                patch.object(plugin, 'classify', side_effect=lambda value: classified.append(value) or {
                    'model': 'gpt-test', 'effort': 'high', 'reason': 'jev'}):
            plugin.register(Context())
            self.assertEqual(len(callbacks), 1)
            callback = callbacks[0]
            request = {'model': 'gpt-test', 'input': [{'role': 'user', 'content': 'hello'}]}
            ctx = dict(provider='openai-codex', api_mode='codex_responses',
                       base_url='https://chatgpt.com/backend-api/codex', turn_id='1')
            for surface in ('acp', 'cli'):
                callback(request, lambda value: sent.append(value), session_id=surface, **ctx)
                callback(request, lambda value: sent.append(value), session_id=surface, **ctx)
            self.assertEqual(len(classified), 2)
            self.assertEqual([value['sessionId'] for value in classified], ['acp', 'cli'])
            self.assertEqual([value['turnId'] for value in classified], ['1', '1'])
            self.assertEqual([value['reasoning']['effort'] for value in sent], ['high'] * 4)
            self.assertNotIn('reasoning', request)
            callback(request, lambda value: sent.append(value), session_id='acp', **{**ctx, 'turn_id': '2'})
            self.assertEqual(len(classified), 3)
            other = {'model': 'native-foreign'}
            self.assertIs(callback(other, lambda value: value, provider='anthropic'), other)

    def test_speed_alias_routes_only_to_models_offering_that_tier(self):
        plugin = self.load_plugin()
        tier = lambda *ids: [{'id': i} for i in ids]
        models = [
            {'slug': 'gpt-ultra', 'service_tiers': tier('priority', 'ultrafast'),
             'supported_reasoning_levels': [{'effort': 'low'}]},
            {'slug': 'gpt-plain', 'service_tiers': tier('priority'),
             'supported_reasoning_levels': [{'effort': 'low'}]},
        ]
        callbacks, classified, sent = [], [], []
        settings = {'model_id': 'jev-auto', 'speed_models': {
            'jev-auto-ultrafast': 'ultrafast', 'jev-auto-fast': 'priority'}}

        class Context:
            def register_middleware(self, name, callback):
                callbacks.append(callback)

            def get_config(self, key, default=None):
                return settings.get(key, default)

        def decide(value):
            classified.append(value)
            return {'model': value['models'][-1]['slug'], 'effort': 'low', 'reason': 'jev'}

        with patch.object(plugin, 'load_oauth_catalog', return_value=models), \
                patch.object(plugin, 'classify', side_effect=decide):
            plugin.register(Context())
            callback = callbacks[0]
            ctx = dict(provider='openai-codex', api_mode='codex_responses',
                       base_url='https://chatgpt.com/backend-api/codex', session_id='s')
            request = {'model': 'gpt-ultra', 'input': [{'role': 'user', 'content': 'hi'}]}
            callback(request, sent.append, model='jev-auto-ultrafast', turn_id='1', **ctx)
            self.assertEqual([m['slug'] for m in classified[-1]['models']], ['gpt-ultra'])
            self.assertEqual((sent[-1]['model'], sent[-1]['service_tier']), ('gpt-ultra', 'ultrafast'))
            callback(request, sent.append, model='jev-auto-fast', turn_id='2', **ctx)
            self.assertEqual(len(classified[-1]['models']), 2)
            self.assertEqual((sent[-1]['model'], sent[-1]['service_tier']), ('gpt-plain', 'priority'))
            callback(request, sent.append, model='jev-auto', turn_id='3', **ctx)
            self.assertNotIn('service_tier', sent[-1])
            fixed = {'model': 'gpt-plain'}
            callback(fixed, sent.append, model='gpt-plain', turn_id='4', **ctx)
            self.assertIs(sent[-1], fixed)
            self.assertNotIn('service_tier', request)

    def test_classifier_failure_preserves_native_request_without_exiting_gateway(self):
        plugin = self.load_plugin()
        callbacks = []

        class Context:
            def register_middleware(self, name, callback):
                callbacks.append(callback)

        models = [{'slug': 'gpt-test', 'supported_reasoning_levels': [{'effort': 'low'}]}]
        with patch.object(plugin, 'load_oauth_catalog', return_value=models), \
                patch.object(plugin, 'classify', side_effect=TimeoutError) as classify:
            plugin.register(Context())
            request = {'model': 'gpt-test', 'reasoning': {'effort': 'low'}}
            result = callbacks[0](request, lambda value: value, provider='openai-codex',
                                 api_mode='codex_responses', base_url='https://chatgpt.com/backend-api/codex',
                                 session_id='acp', turn_id='1')
            self.assertIs(result, request)
            callbacks[0](request, lambda value: value, provider='openai-codex',
                         api_mode='codex_responses', base_url='https://chatgpt.com/backend-api/codex',
                         session_id='acp', turn_id='1')
            self.assertEqual(classify.call_count, 1)
            callbacks[0](request, lambda value: value, provider='openai-codex',
                         api_mode='codex_responses', base_url='https://chatgpt.com/backend-api/codex',
                         session_id='acp', turn_id='2')
            self.assertEqual(classify.call_count, 2)

    def test_classifier_subprocess_does_not_inherit_provider_secrets(self):
        plugin = self.load_plugin()
        from types import SimpleNamespace
        with patch.dict(os.environ, {'OPENAI_API_KEY': 'test-provider-secret',
                                     'JEV_API_KEY': 'test-routing-key'}, clear=True), \
                patch.object(plugin.shutil, 'which', return_value='/node'), \
                patch.object(plugin.subprocess, 'run', return_value=SimpleNamespace(
                    stdout='{"model":"gpt-test","effort":"low"}')) as run:
            plugin.classify({'prompt': 'hello'})
            self.assertNotIn('OPENAI_API_KEY', run.call_args.kwargs.get('env', os.environ))
            self.assertEqual(run.call_args.kwargs['env']['JEV_API_KEY'], 'test-routing-key')


if __name__ == '__main__':
    unittest.main()
