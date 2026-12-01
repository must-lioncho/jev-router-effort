import importlib.util
from pathlib import Path
import unittest

PLUGIN = Path(__file__).resolve().parents[1] / 'src/hermes-codex-plugin/__init__.py'
spec = importlib.util.spec_from_file_location('hermes_codex_plugin', PLUGIN)
assert spec is not None and spec.loader is not None
plugin = importlib.util.module_from_spec(spec)
if PLUGIN.exists():
    spec.loader.exec_module(plugin)


class MiddlewareTests(unittest.TestCase):
    def test_rewrites_real_payload_once_per_turn_and_retains_tool_context(self):
        self.assertTrue(hasattr(plugin, 'OAuthRouter'), 'OAuth middleware is missing')
        calls = []
        models = [{'slug': 'gpt-test', 'supported_reasoning_levels': [{'effort': 'high'}]}]
        router = plugin.OAuthRouter(lambda: models, lambda value: calls.append(value) or {
            'model': 'gpt-test', 'effort': 'high', 'reason': 'jev'})
        request = {'model': 'gpt-test', 'reasoning': {'effort': 'low'},
                   'input': [{'role': 'user', 'content': 'debug this race'}], 'tools': [{'name': 'read'}]}
        sent = []
        def send(value):
            sent.append(value)
            return 'actual-provider-response'
        context = dict(provider='openai-codex', api_mode='codex_responses',
                       base_url='https://chatgpt.com/backend-api/codex', session_id='s', turn_id='1')
        self.assertEqual(router.execute(request, send, **context), 'actual-provider-response')
        self.assertEqual(sent[0]['reasoning']['effort'], 'high')
        self.assertEqual(request['reasoning']['effort'], 'low')
        self.assertEqual(sent[0]['tools'], request['tools'])
        request['input'].append({'type': 'function_call_output', 'output': 'done'})
        router.execute(request, send, **context)
        self.assertEqual(len(calls), 1)
        self.assertEqual(sent[-1]['reasoning']['effort'], 'high')
        router.execute(request, send, **{**context, 'turn_id': '2'})
        self.assertEqual(len(calls), 2)

    def test_other_providers_and_invalid_decisions_never_execute(self):
        self.assertTrue(hasattr(plugin, 'OAuthRouter'), 'OAuth middleware is missing')
        router = plugin.OAuthRouter(lambda: [{'slug': 'gpt-test'}],
                                    lambda value: {'model': 'claude-foreign', 'effort': 'ultra'})
        request = {'model': 'gpt-test', 'input': [{'role': 'user', 'content': 'hello'}]}
        def forbidden(value):
            self.fail('Provider must not execute')
        with self.assertRaises(SystemExit):
            router.execute(request, forbidden, provider='anthropic')
        with self.assertRaises(SystemExit):
            router.execute(request, forbidden, provider='openai-codex', api_mode='codex_responses',
                           base_url='https://chatgpt.com/backend-api/codex', session_id='s', turn_id='1')


if __name__ == '__main__':
    unittest.main()
