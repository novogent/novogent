"""Each Bot is told its own folder in the working folder the server wrote down."""

import json
import tempfile
import unittest
from pathlib import Path

from registrations import module

files = module("files")
ADA = "b~" + "a" * 32
BORA = "b~" + "b" * 32


class BotFilesTest(unittest.TestCase):
    def setUp(self):
        self.hermes = Path(tempfile.mkdtemp())
        (self.hermes / "novogent").mkdir()

    def told(self, profile):
        return files.workspace_for(self.hermes, profile)[1]

    def write_workspace(self, root, bot_ids):
        data = {"root": root, "botIds": bot_ids}
        (self.hermes / "novogent" / files.WORKSPACE_FILE).write_text(json.dumps(data))

    def test_a_bot_learns_its_own_folder_by_absolute_path(self):
        self.write_workspace("/srv/acme/work", {"ada": ADA, "bora": BORA})
        text = self.told("ada")
        self.assertIn(f"/srv/acme/work/bots/{ADA}", text)
        self.assertNotIn("/bots/ada", text)
        self.assertNotIn(BORA, text)
        self.write_workspace("/srv/acme/work", {"renamed": ADA, "ada": BORA})
        self.assertEqual(self.told("renamed"), text)
        self.assertIn(f"/srv/acme/work/bots/{BORA}", self.told("ada"))

    def test_no_working_folder_or_an_odd_profile_tells_nothing(self):
        self.assertEqual(self.told("ada"), "")
        self.write_workspace("relative/path", {"ada": ADA})
        self.assertEqual(self.told("ada"), "")
        self.write_workspace("/srv/acme/work", {"../ada": ADA, "bora": BORA})
        self.assertEqual(self.told("../ada"), "")
        self.assertEqual(self.told("ada"), "")
        self.assertIn(BORA, self.told("bora"))
        for value in [None, [], "ada", "../ada", ADA + "\n", ADA[:-1], ADA.upper()]:
            self.write_workspace("/srv/acme/work", {"ada": value})
            self.assertEqual(files.workspace_for(self.hermes, "ada"), ("", ""))


if __name__ == "__main__":
    unittest.main()
