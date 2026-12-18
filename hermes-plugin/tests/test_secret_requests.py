"""The secret request tool: its schema, the route it calls and what a Bot reads when it fails."""

import importlib.util
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", PLUGIN_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


secret_requests = load("secret_requests")
channel = load("channel")

ARGS = {
    "action": "accounts.addKey",
    "input": {"service": "openrouter"},
    "fields": [{"name": "value", "label": "API key"}],
    "reason": "To use the models of this account",
}


class SecretRequestTest(unittest.TestCase):
    def test_the_schema_needs_the_action_its_fields_and_a_reason_and_takes_no_value(self):
        parameters = secret_requests.REQUEST_SECRET["parameters"]
        self.assertEqual(parameters["required"], ["action", "fields", "reason"])
        self.assertEqual(set(parameters["properties"]), {"action", "input", "fields", "reason"})
        self.assertFalse(parameters["additionalProperties"])
        field = parameters["properties"]["fields"]["items"]
        self.assertEqual(set(field["properties"]), {"name", "label"})
        self.assertFalse(field["additionalProperties"])

    def test_a_request_goes_to_its_route_with_the_session_and_comes_back_as_the_server_said(self):
        calls = []

        def call(root, tool, profile, args, **options):
            calls.append((tool, profile, args, options))
            return {"ok": True, "asked": True, "message": "Asked."}

        answer = secret_requests.ask(Path("/nowhere"), "ada", ARGS, "s1", call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": True, "asked": True, "message": "Asked."})
        self.assertEqual(calls, [("request_secret", "ada", ARGS, {"session": "s1"})])

    def test_an_unreachable_server_asks_nobody_and_keeps_the_value_out_of_the_chat(self):
        def call(*_args, **_options):
            return {"ok": False, "error": channel.UNREACHABLE}

        answer = secret_requests.ask(Path("/nowhere"), "ada", ARGS, "s1", call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": False, "error": secret_requests.UNASKED})
        self.assertIn("do not ask for the value in the chat", answer["error"])


if __name__ == "__main__":
    unittest.main()
