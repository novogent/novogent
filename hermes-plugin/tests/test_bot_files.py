"""Each Bot's sessions name its own folder in the working folder the server wrote down."""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("novogent_plugin_files_section", PLUGIN_DIR / "files.py")
files = importlib.util.module_from_spec(spec)
spec.loader.exec_module(files)


class BotFilesSection(unittest.TestCase):
    def setUp(self):
        self.hermes = Path(tempfile.mkdtemp())
        (self.hermes / "novogent").mkdir()
        files._hermes_root = lambda: self.hermes

    def write_root(self, root):
        (self.hermes / "novogent" / files.WORKSPACE_FILE).write_text(json.dumps({"root": root}))

    def test_a_bot_learns_its_own_folder_by_absolute_path(self):
        self.write_root("/srv/acme/work")
        text = files.section({"profile_name": "ada", "platform": "cron", "cwd": "/tmp"})
        self.assertIn("/srv/acme/work/bots/ada", text)
        self.assertIn("bots/<its profile name>/", text)

    def test_no_working_folder_or_an_odd_profile_gives_no_section(self):
        self.assertEqual(files.section({"profile_name": "ada"}), "")
        self.write_root("relative/path")
        self.assertEqual(files.section({"profile_name": "ada"}), "")
        self.write_root("/srv/acme/work")
        self.assertEqual(files.section({"profile_name": "../ada"}), "")


if __name__ == "__main__":
    unittest.main()
