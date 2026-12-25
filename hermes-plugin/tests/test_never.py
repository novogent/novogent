"""The company's "never" rules, against a real Hermes root on disk."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module, registrations

never = module("never")

ADA = "b~" + "a" * 32
BORA = "b~" + "b" * 32
SEND = "mcp__gmail__send_email"


def rule(**parts):
    return {
        "id": "r1", "bots": None, "what": "send", "prefixes": None, "tools": None,
        "to": "anyone", "addresses": [], "say": "never write to anna@buyer.example", **parts,
    }


class NeverTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        (self.root / "novogent").mkdir()

    def write(self, *rules):
        (self.root / "novogent" / never.RULES_FILE).write_text(json.dumps({"rules": rules}), encoding="utf-8")

    def refused(self, tool, args, bot=ADA):
        return never.refusal(self.root, bot, tool, args) is not None

    def test_one_address_is_refused_however_the_call_writes_it(self):
        self.write(rule(to="these", addresses=["anna@buyer.example"]))
        for to in (
            ["Sam <sam@buyer.example>", "Anna Lind <Anna@Buyer.example>"],
            '[{"name": "Anna", "email": "anna@buyer.example"}]',
        ):
            with self.subTest(to):
                self.assertTrue(self.refused(SEND, {"to": to, "body": "Hello"}))
        self.assertTrue(self.refused("terminal", {"command": "gws gmail send --to anna@buyer.example --body hi"}))
        quoting = {"to": "sam@buyer.example", "body": "anna@buyer.example is away"}
        self.assertFalse(self.refused(SEND, quoting))

    def test_nobody_but_our_domain_refuses_outsiders_and_whoever_is_not_named(self):
        self.write(rule(to="others", addresses=["@ours.example"]))
        self.assertFalse(self.refused(SEND, {"to": ["a@ours.example"], "cc": "b@eu.ours.example"}))
        self.assertTrue(self.refused(SEND, {"to": ["a@ours.example"], "bcc": ["c@notours.example"]}))
        self.assertTrue(self.refused("mcp__gmail__reply_to_thread", {"thread": "t1", "body": "Hi"}))
        self.assertFalse(self.refused("mcp__gmail__search_mail", {"to": "c@else.example"}))

    def test_deleting_is_refused_by_name_action_and_label_and_reading_is_not(self):
        self.write(rule(what="remove", prefixes=["mcp__gmail__", "connectors__gmail__"]))
        self.assertTrue(self.refused("connectors__gmail__GMAIL_DELETE_MESSAGE", {"id": "1"}))
        self.assertTrue(self.refused("mcp__gmail__modify", {"add": ["TRASH"]}))
        self.assertFalse(self.refused("mcp__gmail__list_trash", {}))
        self.assertFalse(self.refused("connectors__gmail__GMAIL_LIST_TRASH", {}))
        self.assertFalse(self.refused("connectors__gmail__GMAIL_FETCH_EMAILS", {"label_ids": ["TRASH"]}))
        self.assertFalse(self.refused("mcp__notion__delete_page", {"id": "1"}))

    def test_a_rule_holds_only_the_bots_it_names(self):
        self.write(rule(what="tool", tools=["mcp__shop__refund"], bots=[ADA]))
        self.assertTrue(self.refused("mcp__shop__refund", {}))
        self.assertFalse(self.refused("mcp__shop__refund", {}, bot=BORA))

    def test_rules_nobody_can_read_stop_what_cannot_be_undone(self):
        self.assertFalse(self.refused(SEND, {"to": "a@b.example"}))
        (self.root / "novogent" / never.RULES_FILE).write_text("{", encoding="utf-8")
        self.assertTrue(self.refused(SEND, {"to": "a@b.example"}))
        self.assertFalse(self.refused("mcp__gmail__search_mail", {"query": "x"}))

    def test_a_refused_send_names_its_rule_and_leaves_no_draft(self):
        self.write(rule())
        asked = []
        company = module("company")
        with (
            mock.patch.object(company, "_root", return_value=self.root),
            mock.patch.object(company, "_profile", return_value="ada"),
            mock.patch.object(company, "call_server", side_effect=lambda *a, **k: asked.append(a) or {}),
        ):
            said = [
                gate(tool_name=SEND, args={"to": "anna@buyer.example"})
                for gate in (never.gate, module("sends").gate)
            ]
        self.assertIn("never write to anna@buyer.example", said[0]["message"])
        self.assertIsNone(said[1])
        self.assertEqual(asked, [])

    def test_the_rules_are_read_before_every_gate_that_holds_a_call(self):
        gates = [gate.__module__.rpartition(".")[2] for gate in registrations().hooks["pre_tool_call"]]
        self.assertLess(gates.index("never"), min(gates.index(name) for name in ("trial", "fence", "sends", "sources")))


if __name__ == "__main__":
    unittest.main()
