"""set_up_bot on a profile laid out as Hermes keeps it, with Hermes's own profile writer."""

import tempfile
import unittest
from pathlib import Path

from hermes_yaml import safe_load
from registrations import module

bots = module("bots")
ARGS = {"name": "Scout", "title": "Watches the news", "instructions": "You are Scout. Check twice."}
STYLE = {"tone": "direct", "length": "short", "rules": "No tables."}


class SetUpBotTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.home = self.root / "profiles" / "bot-1a2b3c"
        self.home.mkdir(parents=True)
        (self.home / "SOUL.md").write_text("Setup instructions.\n", encoding="utf-8")
        self.refreshed = []
        self.kept = []

    def set_up(self, home, args):
        return bots.set_up(home, args, self.refreshed.append, self.kept.append)

    def test_the_profile_takes_the_name_title_and_instructions_and_its_chats_refresh(self):
        result = self.set_up(self.home, ARGS)
        self.assertEqual(result, {"ok": True, "name": "Scout", "title": "Watches the news"})
        self.assertEqual((self.home / "SOUL.md").read_text(encoding="utf-8"), ARGS["instructions"] + "\n")
        meta = safe_load((self.home / "profile.yaml").read_text(encoding="utf-8"))
        self.assertEqual(meta["display_name"], "Scout")
        self.assertEqual(meta["description"], "Watches the news")
        self.assertEqual(self.refreshed, ["bot-1a2b3c"])
        self.assertEqual(self.kept, [])

    def test_a_way_of_answering_is_saved_whole_beside_the_instructions(self):
        self.assertTrue(self.set_up(self.home, {**ARGS, "answer_style": STYLE})["ok"])
        self.assertTrue(self.set_up(self.home, {**ARGS, "answer_style": {"length": "short"}})["ok"])
        self.assertEqual(self.kept, [STYLE, {"tone": "", "length": "short", "rules": ""}])

    def test_a_missing_or_too_long_field_changes_nothing(self):
        for args in (
            {**ARGS, "name": " "},
            {**ARGS, "title": "x" * 81},
            {"name": "Scout"},
            {**ARGS, "answer_style": {"tone": "grim"}},
            {**ARGS, "answer_style": {"rules": "x" * 1201}},
        ):
            result = self.set_up(self.home, args)
            self.assertFalse(result["ok"])
        self.assertEqual(self.kept, [])
        self.assertEqual((self.home / "SOUL.md").read_text(encoding="utf-8"), "Setup instructions.\n")
        self.assertFalse((self.home / "profile.yaml").exists())
        self.assertEqual(self.refreshed, [])

    def test_the_main_bot_is_never_set_up_this_way(self):
        result = self.set_up(self.root, ARGS)
        self.assertFalse(result["ok"])
        self.assertFalse((self.root / "profile.yaml").exists())
        self.assertEqual(self.refreshed, [])

    def test_the_schema_requires_who_the_bot_is_and_not_how_it_answers(self):
        parameters = bots.SET_UP_BOT["parameters"]
        self.assertEqual(set(parameters["required"]), {"name", "title", "instructions"})
        self.assertFalse(parameters["additionalProperties"])


if __name__ == "__main__":
    unittest.main()
