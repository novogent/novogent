"""The notes that tell a Bot what its last reply in Novogent's chat could not show."""

import importlib
import unittest

from registrations import registrations

registrations()
replies = importlib.import_module("novogent_plugin.replies")

HISTORY = [
    {"role": "user", "content": "Show the board"},
    {"role": "assistant", "content": None, "tool_calls": [{"id": "t1"}]},
    {"role": "tool", "content": "{}"},
    {"role": "assistant", "content": '::preview{file="board.html"}\n\nHere it is.'},
    {"role": "user", "content": "Thanks, and the totals?"},
]


class RepliesTest(unittest.TestCase):
    def setUp(self):
        self.calls = []

    def call(self, notes):
        def server(root, name, profile, args, **options):
            self.calls.append((name, profile, args, options.get("route")))
            return notes

        return server

    def test_what_the_last_reply_could_not_show_reaches_the_next_turn(self):
        text = replies.last_reply(HISTORY)
        self.assertEqual(text, '::preview{file="board.html"}\n\nHere it is.')
        found = replies.notes(
            text,
            "/hermes",
            "ada",
            self.call({"ok": True, "notes": ['::preview{file="board.html"} showed nothing.']}),
        )
        self.assertEqual(self.calls, [("check", "ada", {"text": text}, "replies")])
        self.assertEqual(
            found.splitlines(), [replies.HEADING, '- ::preview{file="board.html"} showed nothing.']
        )

    def test_a_widget_line_alone_is_checked(self):
        note = '::metric needs value="…", a number such as 21430 or 32K, so the person saw an empty card in its place.'
        found = replies.notes(
            '::metric{label="Churn" value="low"}',
            "/hermes",
            "ada",
            self.call({"ok": True, "notes": [note]}),
        )
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(found.splitlines(), [replies.HEADING, f"- {note}"])

    def test_a_plain_reply_a_messaging_platform_or_a_stopped_server_adds_nothing(self):
        self.assertIsNone(replies.notes("All done.", "/hermes", "ada", self.call({"ok": True})))
        self.assertEqual(self.calls, [])
        stopped = self.call({"ok": False, "error": "unreachable"})
        self.assertIsNone(replies.notes("MEDIA:/tmp/x.pdf", "/hermes", "ada", stopped))
        self.assertIsNone(replies.check(platform="telegram", conversation_history=HISTORY))


if __name__ == "__main__":
    unittest.main()
