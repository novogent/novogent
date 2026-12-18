"""The teammate question tool: its schema and the call it makes."""

import importlib.util
import json
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", PLUGIN_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


teammates = load("teammates")


class TeammatesTest(unittest.TestCase):
    def test_the_schema_needs_the_teammate_and_the_message_and_takes_nothing_else(self):
        parameters = teammates.ASK_TEAMMATE["parameters"]
        self.assertEqual(parameters["required"], ["teammate", "message"])
        self.assertEqual(set(parameters["properties"]), {"teammate", "message"})
        self.assertFalse(parameters["additionalProperties"])

    def test_a_question_goes_with_its_session_and_waits_longer_than_the_server(self):
        calls = []

        def call(root, tool, profile, args, **options):
            calls.append((tool, profile, args, options))
            return {"ok": True, "result": {"teammate": "bora", "reply": "Yes."}}

        answer = teammates.ask(Path("/nowhere"), "ada", {"teammate": "bora", "message": "?"}, "s1", call)
        self.assertEqual(answer["result"]["reply"], "Yes.")
        tool, profile, _args, options = calls[0]
        self.assertEqual((tool, profile, options["session"]), ("ask_teammate", "ada", "s1"))
        self.assertGreater(options["timeout"], 5 * 60)
        self.assertLess(options["timeout"], 420)

    def test_an_unreachable_server_is_the_answer_as_it_came(self):
        def call(*_args, **_options):
            return {"ok": False, "error": "Novogent is not reachable."}

        answer = teammates.ask(Path("/nowhere"), "ada", {"teammate": "bora", "message": "?"}, None, call)
        self.assertEqual(json.loads(json.dumps(answer))["ok"], False)


if __name__ == "__main__":
    unittest.main()
