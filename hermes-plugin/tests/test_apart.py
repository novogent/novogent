"""What a Bot several people work with may not read or write with Hermes's own tools."""

import unittest
from unittest import mock

from registrations import module

apart = module("apart")
company = module("company")
ALLOWED = {"ok": True, "result": {"allowed": True}}


class ApartTest(unittest.TestCase):
    def call(self, tool, mark="on", answer=ALLOWED):
        read = mark if callable(mark) else (lambda _key: mark)
        with mock.patch.object(company, "call_server", return_value=answer) as self.server:
            return apart.gate(read)(tool_name=tool, session_id="s1", turn_id="t1")

    def test_other_sessions_and_shared_notes_stay_closed_once_the_mark_is_there(self):
        def unreadable(_key):
            raise OSError("no config")

        for mark in ("preparing", "on", unreadable):
            for tool in ("session_search", "memory"):
                self.assertEqual(self.call(tool, mark)["action"], "block")
        self.assertIsNone(self.call("session_search", None))
        self.assertIsNone(self.call("terminal"))

    def test_a_skill_everyone_gets_changes_only_when_the_server_says_so(self):
        self.assertIsNone(self.call("skill_manage"))
        self.assertEqual(self.server.call_args.args[1], "may_teach")
        refused = self.call("skill_manage", answer={"ok": False, "error": "Only a manager."})
        self.assertEqual(refused, {"action": "block", "message": "Only a manager."})
        self.assertIsNone(self.call("skill_manage", mark=None))
        self.server.assert_not_called()


if __name__ == "__main__":
    unittest.main()
