"""The budget gate against a real home on disk."""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_budget():
    spec = importlib.util.spec_from_file_location("novogent_plugin_budget", PLUGIN_DIR / "budget.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


budget = load_budget()


class GateTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        budget._home = lambda: self.home

    def write(self, body):
        (self.home / "novogent").mkdir(exist_ok=True)
        (self.home / "novogent" / budget.STOP_FILE).write_text(body, encoding="utf-8")

    def test_a_bot_without_the_stop_file_runs(self):
        self.assertIsNone(budget.gate(session_id="s1", user_message="hi"))

    def test_a_stopped_bot_is_refused_with_the_reason(self):
        self.write(json.dumps({"reason": "Spent $5.20 of $5.00 this month.", "at": "2026-12-01"}))
        verdict = budget.gate(session_id="s1", user_message="hi")
        self.assertEqual(verdict["action"], "block")
        self.assertIn("reached a limit on its model use", verdict["message"])
        self.assertIn("Spent $5.20 of $5.00 this month.", verdict["message"])

    def test_an_unreadable_stop_file_still_stops_the_bot(self):
        self.write("not json")
        verdict = budget.gate()
        self.assertEqual(verdict["action"], "block")
        self.assertEqual(verdict["message"], budget.REFUSAL)

    def test_a_home_that_cannot_be_read_lets_the_turn_through(self):
        def broken():
            raise RuntimeError("no home")

        budget._home = broken
        self.assertIsNone(budget.gate())


if __name__ == "__main__":
    unittest.main()
