"""set_up_bot: what it has the Novogent server change, and what it leaves alone when that is refused."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module, registrations

bots = module("bots")
OWN = "b~" + "1" * 32
ARGS = {"name": "Scout", "title": "Watches the news", "instructions": "You are Scout. Check twice."}
STYLE = {"tone": "direct", "length": "short", "rules": "No tables."}


class SetUpBotTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.root / "novogent").mkdir()
        self.bindings({"bot-1a2b3c": OWN})
        self.calls = []
        self.refusal = {}
        self.look = "saved"

    def bindings(self, ids):
        (self.root / "novogent" / "workspace.json").write_text(json.dumps({"botIds": ids, "root": None}))

    def call(self, _root, name, profile, args, **_kwargs):
        action = args.get("action", name)
        self.calls.append((action, profile, args))
        if action in self.refusal:
            return self.refusal[action]
        shown = {"bot": {"name": "New", "hue": 210, "template": None}, "look": self.look}
        return {"ok": True, "result": {"result": shown, "as": "asked by Ada"}}

    def set_up(self, args, profile="bot-1a2b3c"):
        return bots.set_up(self.root, profile, args, self.call)

    def test_the_server_makes_the_change_for_the_person_behind_the_turn(self):
        self.assertEqual(self.set_up(ARGS), {"ok": True, "name": "Scout", "title": "Watches the news"})
        self.assertEqual([call[0] for call in self.calls], ["botAdmin.get", "botAdmin.update"])
        self.assertEqual(self.calls[1][2]["input"], {
            "botId": OWN, "name": "Scout", "role": "Watches the news", "hue": 210, "template": None,
            "soul": "You are Scout. Check twice.\n",
        })

    def test_a_way_of_answering_is_sent_whole_as_the_server_keeps_it(self):
        for given, sent in (
            (STYLE, STYLE),
            ({"length": "short"}, {"tone": None, "length": "short", "rules": ""}),
        ):
            self.assertTrue(self.set_up({**ARGS, "answer_style": given})["ok"])
            self.assertEqual(self.calls[-1][2]["input"]["answerStyle"], sent)

    def test_starters_with_both_parts_are_sent_and_too_many_change_nothing(self):
        whole = {"label": " Draft an offer ", "message": "Draft an offer. The client:"}
        mail = {"label": "New mail", "message": "Read my mail. Send nothing.", "needs": "mail"}
        self.assertTrue(self.set_up({**ARGS, "starters": [whole, {"label": "Half"}, mail]})["ok"])
        self.assertEqual(self.calls[-1][2]["input"]["starters"], [
            {"label": "Draft an offer", "message": "Draft an offer. The client:"}, mail,
        ])
        self.calls.clear()
        self.assertFalse(self.set_up({**ARGS, "starters": [whole] * 4})["ok"])
        self.assertEqual(self.calls, [])

    def test_a_person_who_may_not_manage_the_bot_changes_nothing(self):
        self.refusal["botAdmin.get"] = {"ok": False, "error": "botAdmin.get: FORBIDDEN: No access."}
        answer = self.set_up({**ARGS, "answer_style": STYLE})
        self.assertFalse(answer["ok"])
        self.assertIn("nothing about you changed", answer["error"])
        self.assertIn("No access.", answer["error"])
        self.assertNotIn("botAdmin.update", [call[0] for call in self.calls])

    def test_a_server_that_does_not_answer_changes_nothing(self):
        company = module("company")
        with mock.patch.object(company, "_root", return_value=self.root), mock.patch.object(
            company, "_profile", return_value="bot-1a2b3c"
        ), mock.patch("pathlib.Path.write_text", side_effect=AssertionError("wrote a file")):
            answer = json.loads(bots.set_up_bot(ARGS))
        self.assertFalse(answer["ok"])
        self.assertIn(module("channel").UNREACHABLE, answer["error"])
        self.bindings({})
        self.assertIn(bots.UNREACHABLE, self.set_up(ARGS)["error"])
        self.assertEqual(self.calls, [])

    def test_a_name_the_profile_could_not_keep_is_told(self):
        self.look = "unavailable"
        self.assertEqual(self.set_up(ARGS), {"ok": False, "error": bots.UNNAMED})

    def test_a_missing_or_too_long_field_asks_nothing(self):
        for args in (
            {**ARGS, "name": " "},
            {**ARGS, "title": "x" * 81},
            {"name": "Scout"},
            {**ARGS, "answer_style": {"tone": "grim"}},
            {**ARGS, "answer_style": {"rules": "x" * 1201}},
        ):
            self.assertFalse(self.set_up(args)["ok"])
        self.assertEqual(self.calls, [])

    def test_the_main_bot_is_never_set_up_this_way(self):
        self.assertEqual(self.set_up(ARGS, profile="default"), {"ok": False, "error": bots.MAIN_BOT})
        self.assertEqual(self.calls, [])

    def test_the_schema_requires_who_the_bot_is_and_not_how_it_answers(self):
        self.assertIn("set_up_bot", registrations().tools)
        parameters = bots.SET_UP_BOT["parameters"]
        self.assertEqual(set(parameters["required"]), {"name", "title", "instructions"})
        self.assertFalse(parameters["additionalProperties"])


if __name__ == "__main__":
    unittest.main()
