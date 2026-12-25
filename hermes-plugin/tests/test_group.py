"""A Bot in a group chat learns which group it is and how its notes are kept, and nobody else does.
One a person holds back passes its turn unasked, and reads afterwards what it missed."""

import json
import tempfile
import unittest
from pathlib import Path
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


PROMPT = (
    "New messages in this thread since your last turn (oldest first):\n"
    "  User (user): {said}\n\nRules for this Discussion:\n- Reply."
)


class HeldMember(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "novogent").mkdir()
        for name, value in (("_root", self.root), ("_profile", "ada"), ("_group_title", "Group: g-1")):
            patch = mock.patch.object(group.company, name, return_value=value)
            patch.start()
            self.addCleanup(patch.stop)

    def hold(self, **kinds):
        path = self.root / "novogent" / group.HOLDS_FILE
        path.write_text(json.dumps({"rooms": {"g-1": {"ada": kinds}}}))

    def test_a_quiet_member_passes_and_a_stopped_one_asks_nothing_more(self):
        from hermes_cli.middleware import RequestBlocked

        seat = {"platform": "bot_room", "session_id": "s1"}
        self.hold(quiet=0)
        self.assertEqual(group.gate(**seat), {"action": "block", "message": "(pass)"})
        self.assertIsNone(group.cut(**seat))
        self.hold(stop=4_102_444_800)
        with self.assertRaises(RequestBlocked):
            group.cut(**seat)

    def test_a_stop_and_a_skip_end_one_turn_and_leave_the_next(self):
        from hermes_cli.middleware import RequestBlocked

        seat = {"platform": "bot_room", "session_id": "s1"}
        self.hold(stop=4_102_444_801)
        with self.assertRaises(RequestBlocked):
            group.cut(turn_id="t1", **seat)
        self.assertIsNone(group.gate(turn_id="t2", **seat))
        self.assertIsNone(group.cut(turn_id="t2", **seat))
        self.hold(skip=4_102_444_802)
        self.assertIsNotNone(group.gate(turn_id="t3", **seat))
        self.assertIsNone(group.gate(turn_id="t4", **seat))
        self.hold(quiet=0)
        for turn in ("t5", "t6"):
            self.assertIsNotNone(group.gate(turn_id=turn, **seat))

    def test_an_old_stop_another_bot_and_another_conversation_hold_nothing(self):
        seat = {"platform": "bot_room", "session_id": "s1"}
        self.hold(stop=1)
        self.assertIsNone(group.gate(**seat))
        self.hold(quiet=0)
        self.assertIsNone(group.gate(platform="desktop", session_id="s1"))
        with mock.patch.object(group.company, "_profile", return_value="bora"):
            self.assertIsNone(group.gate(**seat))

    def test_it_reads_afterwards_what_was_said_meanwhile_and_only_that(self):
        from agent.message_metadata import WITHHELD_PROMPT

        def held(said):
            return {
                "role": "user",
                "content": "withheld",
                "display_metadata": {WITHHELD_PROMPT: PROMPT.format(said=said)},
            }

        answer = {"role": "assistant", "content": "(pass)"}
        now = {"role": "user", "content": PROMPT.format(said="And now?")}
        heard = {"role": "user", "content": PROMPT.format(said="Old news")}
        seat = {"platform": "bot_room", "session_id": "s1"}
        rows = [held("Before that"), answer, heard, answer, held("First"), answer, held("Second"), answer, now]
        text = group.missed(conversation_history=rows, **seat)["context"]
        self.assertLess(text.index("First"), text.index("Second"))
        for other in ("Old news", "Before that", "And now?"):
            self.assertNotIn(other, text)
        self.assertIsNone(group.missed(conversation_history=[heard, answer, now], **seat))


if __name__ == "__main__":
    unittest.main()
