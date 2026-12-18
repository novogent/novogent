"""The Bot's emoji reaction and the notes that tell it of the person's reactions."""

import importlib
import json
import os
import unittest
from types import SimpleNamespace

from registrations import registrations

registrations()
reactions = importlib.import_module("novogent_plugin.reactions")

THUMBS_UP = chr(0x1F44D)


def reaction(role="assistant", text="The report is ready.", emoji=THUMBS_UP):
    return SimpleNamespace(row_id=7, role=role, emoji=emoji, text=text)


class AnnounceTest(unittest.TestCase):
    def setUp(self):
        self.asked = []
        self.pending = [reaction(), reaction(role="user", text="")]
        reactions._take_unseen = lambda session_id: self.asked.append(session_id) or self.pending

    def test_the_reactions_since_the_last_turn_reach_the_bot_as_context(self):
        verdict = reactions.announce(session_id="s1", platform="local")
        self.assertEqual(self.asked, ["s1"])
        self.assertEqual(
            verdict["context"].splitlines(),
            [
                f'[The user reacted {THUMBS_UP} to your message: "The report is ready."]',
                f"[The user reacted {THUMBS_UP} to their own earlier message]",
            ],
        )

    def test_a_messaging_platform_or_a_store_that_fails_adds_nothing(self):
        self.assertIsNone(reactions.announce(session_id="s1", platform="discord"))
        self.assertEqual(self.asked, [])

        def broken(_session_id):
            raise RuntimeError("locked")

        reactions._take_unseen = broken
        self.assertIsNone(reactions.announce(session_id="s1", platform="local"))


class ReactWithEmojiTest(unittest.TestCase):
    def tearDown(self):
        os.environ.pop("HERMES_PLATFORM", None)

    def test_in_a_local_session_hermes_own_tool_takes_the_reaction(self):
        # Outside a turn Hermes's tool finds no session: its own answer proves the call reached it.
        result = json.loads(reactions.react_with_emoji({"emoji": THUMBS_UP, "messages_back": 1}))
        self.assertIn("No active session", result["error"])

    def test_a_messaging_platform_is_refused_before_hermes_is_asked(self):
        os.environ["HERMES_PLATFORM"] = "discord"
        result = json.loads(reactions.react_with_emoji({"emoji": THUMBS_UP}))
        self.assertFalse(result["ok"])
        self.assertIn("only in Novogent's chat", result["error"])


if __name__ == "__main__":
    unittest.main()
