"""set_up_bot on a profile laid out as Hermes keeps it, with Hermes's own profile writer."""

import importlib.util
import tempfile
import unittest
from pathlib import Path

from hermes_yaml import safe_load

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_bots():
    spec = importlib.util.spec_from_file_location("novogent_plugin_bots", PLUGIN_DIR / "bots.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


bots = load_bots()
ARGS = {"name": "Scout", "title": "Watches the news", "personality": "You are Scout. Be brief."}


class SetUpBotTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.home = self.root / "profiles" / "bot-1a2b3c"
        self.home.mkdir(parents=True)
        (self.home / "SOUL.md").write_text("Setup instructions.\n", encoding="utf-8")
        self.refreshed = []

    def test_the_profile_takes_the_name_title_and_personality_and_its_chats_refresh(self):
        result = bots.set_up(self.home, ARGS, self.refreshed.append)
        self.assertEqual(result, {"ok": True, "name": "Scout", "title": "Watches the news"})
        self.assertEqual((self.home / "SOUL.md").read_text(encoding="utf-8"), ARGS["personality"] + "\n")
        meta = safe_load((self.home / "profile.yaml").read_text(encoding="utf-8"))
        self.assertEqual(meta["display_name"], "Scout")
        self.assertEqual(meta["description"], "Watches the news")
        self.assertEqual(self.refreshed, ["bot-1a2b3c"])

    def test_a_missing_or_too_long_field_changes_nothing(self):
        for args in ({**ARGS, "name": " "}, {**ARGS, "title": "x" * 81}, {"name": "Scout"}):
            result = bots.set_up(self.home, args, self.refreshed.append)
            self.assertFalse(result["ok"])
        self.assertEqual((self.home / "SOUL.md").read_text(encoding="utf-8"), "Setup instructions.\n")
        self.assertFalse((self.home / "profile.yaml").exists())
        self.assertEqual(self.refreshed, [])

    def test_the_main_bot_is_never_set_up_this_way(self):
        result = bots.set_up(self.root, ARGS, self.refreshed.append)
        self.assertFalse(result["ok"])
        self.assertFalse((self.root / "profile.yaml").exists())
        self.assertEqual(self.refreshed, [])

    def test_the_schema_requires_every_field_and_nothing_else(self):
        parameters = bots.SET_UP_BOT["parameters"]
        self.assertEqual(set(parameters["required"]), {"name", "title", "personality"})
        self.assertFalse(parameters["additionalProperties"])


if __name__ == "__main__":
    unittest.main()
