"""What a conversation may use of a Bot once an owner turned a part off."""

import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module

reach = module("reach")
turns = module("turns")
ON = {"computer": True, "accounts": True, "files": True}


class ReachTest(unittest.TestCase):
    def call(self, tool, args=None, run=None, **off):
        choice = off.pop("choice", {**ON, **off})
        read = choice if callable(choice) else (lambda _key: choice)
        with mock.patch.object(turns, "current_run", return_value=run):
            return reach.gate(read)(tool_name=tool, args=args or {}, session_id="s1")

    def test_a_part_turned_off_closes_every_tool_that_reaches_it(self):
        for tool in ("terminal", "execute_code", "browser_exec", "computer_use"):
            for part in ON:
                self.assertEqual(self.call(tool, **{part: False})["action"], "block")
        for tool, part in (("read_file", "files"), ("mcp__mail__list", "accounts")):
            self.assertEqual(self.call(tool, **{part: False})["action"], "block")
            self.assertIsNone(self.call(tool, computer=False))
            self.assertIsNone(self.call(tool))
        self.assertIsNone(self.call("web_search", computer=False, accounts=False, files=False))

    def test_a_routine_keeps_them_and_an_unset_bot_is_as_before(self):
        self.assertIsNone(self.call("terminal", run={"kind": "routine", "id": "r1"}, computer=False))
        self.assertIsNone(self.call("terminal", choice=None))

    def test_a_choice_that_cannot_be_read_closes_all(self):
        def unreadable(_key):
            raise OSError("no config")

        for choice in (unreadable, "on", {}):
            self.assertEqual(self.call("read_file", choice=choice)["action"], "block")

    def test_a_picture_is_read_from_the_chat_but_not_from_the_folder(self):
        with tempfile.TemporaryDirectory() as home, mock.patch.object(
            reach, "_home", return_value=Path(home)
        ):
            sent = str(Path(home, "image_cache", "a.png"))
            for source in (sent, "https://example.test/a.png", ".hermes/attachments/a.png"):
                self.assertIsNone(self.call("vision_analyze", {"image_url": source}, files=False))
            for source in ("/work/plan.png", "plan.png", f"{home}/image_cache/../../plan.png"):
                self.assertIsNotNone(self.call("vision_analyze", {"image_url": source}, files=False))

    def test_the_installed_hermes_names_no_other_tool_of_these_kinds(self):
        from tools.toolsets import TOOLSETS

        named = {name: set(TOOLSETS[name]["tools"]) for name in ("terminal", "browser", "computer_use", "file")}
        self.assertLessEqual(named["terminal"] | named["browser"] | named["computer_use"], reach.COMPUTER)
        self.assertLessEqual(named["file"], reach.FILES)


if __name__ == "__main__":
    unittest.main()
