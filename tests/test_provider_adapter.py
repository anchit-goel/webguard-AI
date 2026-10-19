from types import SimpleNamespace
import unittest

from backend.agent.provider import OpenAIProvider, function_schema


class ProviderAdapterTests(unittest.TestCase):
    def test_native_function_call_is_parsed_without_network(self):
        captured = {}
        def create(**kwargs):
            captured.update(kwargs)
            call = SimpleNamespace(type="function_call", name="test_reflected_xss", arguments='{"rationale":"Observed GET input","input_id":"input-1"}')
            return SimpleNamespace(output=[call], usage=SimpleNamespace(model_dump=lambda: {"input_tokens": 12, "output_tokens": 8}))
        provider = OpenAIProvider.__new__(OpenAIProvider)
        provider.client = SimpleNamespace(responses=SimpleNamespace(create=create))
        provider.model = "configured-model"
        decision = provider.decide({"observed_inputs": [{"id": "input-1"}]}, [{"name": "test_reflected_xss", "arguments": {"input_id": "input-1"}}])
        self.assertEqual(decision.name, "test_reflected_xss")
        self.assertEqual(decision.arguments, {"input_id": "input-1"})
        self.assertEqual(decision.rationale, "Observed GET input")
        self.assertEqual(decision.usage["input_tokens"], 12)
        self.assertEqual(captured["model"], "configured-model")
        self.assertFalse(captured["parallel_tool_calls"])
        self.assertEqual(captured["tools"][0]["parameters"]["properties"]["input_id"]["enum"], ["input-1"])

    def test_tool_schema_is_strict_and_has_no_arbitrary_url_field(self):
        schema = function_schema("verify_finding", [{"finding_id": "finding-1", "browser_verify": True}])
        self.assertTrue(schema["strict"])
        self.assertFalse(schema["parameters"]["additionalProperties"])
        self.assertNotIn("url", schema["parameters"]["properties"])
