"""Run with `hermes --run-module unittest discover -s test -p hermes_host_middleware_test.py`."""
import importlib.util
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from hermes_cli.middleware import run_llm_execution_middleware
from hermes_cli import plugins

ROOT = Path(__file__).resolve().parents[1]


class HostMiddlewareTests(unittest.TestCase):
    def test_actual_host_chain_rewrites_and_falls_back_without_duplicate_execution(self):
        spec = importlib.util.spec_from_file_location('jev_host_test', ROOT / 'src/hermes-plugin/__init__.py')
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        callbacks = []
        ctx = SimpleNamespace(register_middleware=lambda name, cb: callbacks.append(cb))
        models = [{'slug': 'gpt-test', 'supported_reasoning_levels': [{'effort': 'low'}, {'effort': 'high'}]}]
        context = dict(provider='openai-codex', api_mode='codex_responses',
                       base_url='https://chatgpt.com/backend-api/codex', session_id='test', turn_id='1')
        request = {'model': 'gpt-test', 'input': [{'role': 'user', 'content': 'hello'}],
                   'reasoning': {'effort': 'low'}, 'tools': [{'name': 'read'}]}
        downstream = []
        manager = SimpleNamespace(_middleware={'llm_execution': callbacks},
                                  _report_hook_failure=lambda *a, **kw: self.fail('Host swallowed middleware failure'))
        with patch.object(module, 'load_oauth_catalog', return_value=models), \
                patch.object(module, 'classify', return_value={'model': 'gpt-test', 'effort': 'high'}) as classify, \
                patch.object(plugins, '_delivery_manager', return_value=manager):
            module.register(ctx)
            def send(value):
                downstream.append(value)
                return 'provider-response'
            self.assertEqual(run_llm_execution_middleware(request, send, **context), 'provider-response')
            self.assertEqual(len(downstream), 1)
            self.assertEqual(downstream[0]['reasoning']['effort'], 'high')
            self.assertEqual(request['reasoning']['effort'], 'low')
            classify.side_effect = TimeoutError
            self.assertEqual(run_llm_execution_middleware(request, send, **{**context, 'turn_id': '2'}),
                             'provider-response')
            self.assertEqual(len(downstream), 2)
            self.assertIs(downstream[1], request)
            continuation = {**request, 'input': [*request['input'],
                {'type': 'function_call_output', 'output': 'tool-result'}]}
            self.assertEqual(run_llm_execution_middleware(continuation, send,
                             **{**context, 'turn_id': '2'}), 'provider-response')
            self.assertEqual(classify.call_count, 2)  # one success, one failed new-turn decision
            self.assertEqual(len(downstream), 3)
            self.assertIs(downstream[2], continuation)


if __name__ == '__main__':
    unittest.main()
