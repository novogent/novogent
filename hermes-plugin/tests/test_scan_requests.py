"""The scan request tool: its schema, the route it calls and what a Bot reads when it fails."""

import importlib.util
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", PLUGIN_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


scan_requests = load("scan_requests")
channel = load("channel")

ARGS = {
    "action": "messaging.whatsAppStart",
    "input": {"botId": "ada", "mode": "spare"},
    "reason": "So customers can write to Ada on WhatsApp",
}


class ScanRequestTest(unittest.TestCase):
    def test_the_schema_names_the_linking_actions_and_takes_no_code(self):
        parameters = scan_requests.REQUEST_SCAN["parameters"]
        self.assertEqual(parameters["required"], ["action", "input", "reason"])
        self.assertEqual(set(parameters["properties"]), {"action", "input", "reason"})
        self.assertFalse(parameters["additionalProperties"])
        self.assertEqual(
            parameters["properties"]["action"]["enum"],
            ["messaging.whatsAppStart", "messaging.telegramStart"],
        )

    def test_a_request_goes_to_its_route_with_the_session_and_comes_back_as_the_server_said(self):
        calls = []

        def call(root, tool, profile, args, **options):
            calls.append((tool, profile, args, options))
            return {"ok": True, "asked": True, "message": "Asked."}

        answer = scan_requests.ask(Path("/nowhere"), "ada", ARGS, "s1", call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": True, "asked": True, "message": "Asked."})
        self.assertEqual(calls, [("request_scan", "ada", ARGS, {"session": "s1"})])

    def test_an_unreachable_server_asks_nobody_and_keeps_codes_out_of_the_chat(self):
        def call(*_args, **_options):
            return {"ok": False, "error": channel.UNREACHABLE}

        answer = scan_requests.ask(Path("/nowhere"), "ada", ARGS, "s1", call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": False, "error": scan_requests.UNASKED})
        self.assertIn("never put a code or a setup link in the chat", answer["error"])


if __name__ == "__main__":
    unittest.main()
