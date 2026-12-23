"""The tools a Bot reads and changes Novogent with: their schemas and the calls they make."""

import importlib.util
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", PLUGIN_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


api = load("api")


class ApiToolsTest(unittest.TestCase):
    def test_a_run_needs_the_action_and_takes_only_its_input(self):
        parameters = api.RUN_NOVOGENT_ACTION["parameters"]
        self.assertEqual(parameters["required"], ["action"])
        self.assertEqual(set(parameters["properties"]), {"action", "input", "key_files"})
        self.assertFalse(parameters["additionalProperties"])

    def test_a_run_goes_with_its_session_and_waits_longer_than_the_server(self):
        calls = []

        def call(root, tool, profile, args, **options):
            calls.append((tool, profile, args, options))
            return {"ok": True, "result": {"result": None, "as": "asked by Ayla"}}

        args = {"action": "backups.setKeep", "input": {"keep": 5}}
        answer = api.run(Path("/nowhere"), "ada", args, "s1", call)
        self.assertEqual(answer["result"]["as"], "asked by Ayla")
        tool, profile, sent, options = calls[0]
        self.assertEqual((tool, profile, sent, options["session"]), ("run_novogent_action", "ada", args, "s1"))
        self.assertGreater(options["timeout"], 5 * 60)
        self.assertLess(options["timeout"], 420)

    def test_a_search_names_no_session(self):
        calls = []

        def call(root, tool, profile, args, **options):
            calls.append((tool, options))
            return {"ok": True, "result": {"actions": []}}

        api.find(Path("/nowhere"), "ada", {"words": "backup"}, call)
        self.assertEqual(calls, [("find_novogent_action", {})])


if __name__ == "__main__":
    unittest.main()
