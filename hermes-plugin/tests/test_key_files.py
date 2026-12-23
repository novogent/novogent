"""A key a Bot made reaches the server from its file, and never the answer the Bot reads."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module

api = module("api")
company = module("company")
key_files = module("key_files")

ACTION = "accounts.addKey"


class KeyFilesTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.home = Path(scratch.name)
        self.server = mock.Mock(return_value={"ok": True, "result": {"result": None}})
        for owner, name, value in (
            (company, "call_server", self.server),
            (company, "_root", lambda: self.home),
            (company, "_profile", lambda: "default"),
            (api, "_home", lambda: self.home),
        ):
            patch = mock.patch.object(owner, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def run_with(self, name):
        args = {"action": ACTION, "input": {"service": "openrouter"}, "key_files": {"value": name}}
        return api.run_novogent_action(args, session_id="s1")

    def test_the_value_goes_to_the_server_alone_and_its_file_is_deleted(self):
        file = key_files.folder(self.home) / "openrouter"
        file.write_text("made-by-the-bot\n")
        answer = self.run_with("openrouter")
        self.assertNotIn("made-by-the-bot", answer)
        sent = self.server.call_args.args[3]
        self.assertEqual(
            sent, {"action": ACTION, "input": {"service": "openrouter"}, "secrets": {"value": "made-by-the-bot"}}
        )
        self.assertFalse(file.exists())

    def test_a_refused_key_keeps_its_file(self):
        self.server.return_value = {"ok": False, "error": "refused"}
        file = key_files.folder(self.home) / "openrouter"
        file.write_text("made-by-the-bot")
        self.run_with("openrouter")
        self.assertTrue(file.exists())

    def test_only_a_plain_file_of_the_folder_is_read(self):
        outside = self.home / "outside"
        outside.write_text("private")
        os.symlink(outside, key_files.folder(self.home) / "link")
        for name in ("link", "../outside", str(outside), "missing", ""):
            answer = json.loads(self.run_with(name))
            self.assertFalse(answer["ok"], name)
            self.assertNotIn("private", answer["error"])
        self.server.assert_not_called()

    def test_a_search_names_the_folder_when_an_action_takes_a_made_key(self):
        self.server.return_value = {"ok": True, "result": {"actions": [{"name": ACTION, "ownKeys": ["value"]}]}}
        found = json.loads(api.find_novogent_action({"words": "add key"}))
        self.assertEqual(found["result"]["key_folder"], str(self.home / key_files.FOLDER))
        self.server.return_value = {"ok": True, "result": {"actions": [{"name": "backups.run"}]}}
        self.assertNotIn("key_folder", json.loads(api.find_novogent_action({}))["result"])


if __name__ == "__main__":
    unittest.main()
