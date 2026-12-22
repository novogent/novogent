"""The working rules reach a conversation once per version, and stand while the server is away."""

import unittest
from unittest import mock

from registrations import module

rules = module("rules")
company = module("company")


class RulesTest(unittest.TestCase):
    def setUp(self):
        self.server = mock.Mock(return_value={"ok": True, "result": {"text": "- Prices: with VAT"}})
        patch = mock.patch.object(company, "call_server", self.server)
        patch.start()
        self.addCleanup(patch.stop)

    def told(self, history=None, child=False):
        said = rules.telling(lambda: child)(session_id="s", turn_id="t", conversation_history=history)
        return said["context"] if said else None

    def test_rules_are_told_once_and_again_when_they_change(self):
        first = self.told()
        self.assertIn("Prices: with VAT", first)
        self.assertEqual(self.server.call_args.args[1], "work_rules")
        history = [{"role": "user", "content": first}]
        self.assertIsNone(self.told(history))
        self.server.return_value = {"ok": True, "result": {"text": "- Prices: without VAT"}}
        self.assertIn("without VAT", self.told(history))

    def test_a_server_that_is_away_costs_only_the_note(self):
        self.server.side_effect = OSError("away")
        self.assertIsNone(self.told())

    def test_a_helper_works_from_its_brief(self):
        self.assertIsNone(self.told(child=True))
        self.server.assert_not_called()


if __name__ == "__main__":
    unittest.main()
