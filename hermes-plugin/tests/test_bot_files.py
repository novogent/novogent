"""Each Bot is told its own folder in the working folder the server wrote down."""

import json
import tempfile
import unittest
from pathlib import Path

from registrations import module

files = module("files")


class BotFilesTest(unittest.TestCase):
    def setUp(self):
        self.hermes = Path(tempfile.mkdtemp())
        (self.hermes / "novogent").mkdir()

    def told(self, profile):
        return files.render(files.read_root(self.hermes), profile)

    def write_root(self, root):
        (self.hermes / "novogent" / files.WORKSPACE_FILE).write_text(json.dumps({"root": root}))

    def test_a_bot_learns_its_own_folder_by_absolute_path(self):
        self.write_root("/srv/acme/work")
        text = self.told("ada")
        self.assertIn("/srv/acme/work/bots/ada", text)
        self.assertIn("bots/<its profile name>/", text)

    def test_no_working_folder_or_an_odd_profile_tells_nothing(self):
        self.assertEqual(self.told("ada"), "")
        self.write_root("relative/path")
        self.assertEqual(self.told("ada"), "")
        self.write_root("/srv/acme/work")
        self.assertEqual(self.told("../ada"), "")


if __name__ == "__main__":
    unittest.main()
