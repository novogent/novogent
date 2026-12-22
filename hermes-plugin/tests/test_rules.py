"""The working rules reach a conversation once per version, its helpers, and a turn without the server."""

import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module

rules = module("rules")
company = module("company")
turns = module("turns")


def answer(text):
    return {"ok": True, "result": {"text": text, "helper": f"helper: {text}", "copy": f"copy: {text}"}}


class RulesTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "novogent").mkdir()
        self.server = mock.Mock(return_value=answer("- Prices: with VAT"))
        self.run_of = mock.Mock(return_value=None)
        for owner, name, value in (
            (company, "call_server", self.server),
            (company, "_root", lambda: self.root),
            (company, "_profile", lambda: "ada"),
            (turns, "current_run", self.run_of),
        ):
            patch = mock.patch.object(owner, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        rules._helpers.clear()

    def told(self, history=None, child=False, session="s", parent=""):
        said = rules.telling(lambda: child)(
            session_id=session, turn_id=f"t-{session}", conversation_history=history,
            parent_session_id=parent,
        )
        return said["context"] if said else None

    def test_rules_are_told_once_and_again_when_they_change(self):
        first = self.told()
        self.assertIn("Prices: with VAT", first)
        self.assertEqual(self.server.call_args.args[1], "work_rules")
        history = [{"role": "user", "content": first}]
        self.assertIsNone(self.told(history))
        self.server.return_value = answer("- Prices: without VAT")
        self.assertIn("without VAT", self.told(history))

    def test_a_routine_is_named_so_that_its_persons_rules_come_too(self):
        self.run_of.return_value = {"kind": "routine", "id": "abc"}
        self.told()
        self.assertEqual(self.server.call_args.kwargs["run"], {"kind": "routine", "id": "abc"})

    def test_without_the_server_a_new_conversation_gets_the_copy_and_a_running_one_keeps_its_rules(self):
        self.server.side_effect = OSError("away")
        self.assertIsNone(self.told())
        self.server.side_effect = None
        first = self.told()
        self.server.side_effect = OSError("away")
        self.assertIsNone(self.told([{"role": "user", "content": first}]))
        copy = self.told(session="new")
        self.assertIn("copy: - Prices: with VAT", copy)
        self.assertIn("does not answer", copy)

    def test_a_helper_holds_the_rules_of_the_turn_that_briefed_it(self):
        self.told()
        self.server.reset_mock()
        self.assertIn("helper: - Prices", self.told(child=True, session="h1", parent="s"))
        self.assertIn("helper: - Prices", self.told(child=True, session="h2", parent="h1"))
        self.server.assert_not_called()


if __name__ == "__main__":
    unittest.main()
