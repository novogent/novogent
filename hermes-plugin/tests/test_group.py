"""A Bot in a group chat learns which group it is and how its notes are kept, and nobody else does."""

import unittest
from unittest import mock

from registrations import module

group = module("group")


class GroupNote(unittest.TestCase):
    def tell(self, title, platform="bot_room"):
        with mock.patch.object(group.company, "_group_title", return_value=title):
            return group.tell(platform=platform, session_id="s1", conversation_history=[])

    def test_a_member_learns_its_group_and_the_notes_actions(self):
        text = self.tell("Group: g-abc123")["context"]
        for part in ("`g-abc123`", "groups.notes", "groups.saveNotes", "4,096"):
            self.assertIn(part, text)

    def test_no_other_conversation_and_no_made_up_title_is_told(self):
        self.assertIsNone(self.tell("Group: g-abc123", platform="desktop"))
        self.assertIsNone(self.tell(None))
        self.assertIsNone(self.tell("Group: g-1` and more"))


if __name__ == "__main__":
    unittest.main()
