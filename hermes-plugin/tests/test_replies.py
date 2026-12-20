"""The notes that tell a Bot how its last reply in Novogent's chat came out."""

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
            self.session = options.get("session")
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

    def test_a_view_fence_alone_is_checked(self):
        note = "```view ad-results showed, but at 343 px wide in the dark theme 1 piece of text is only 0 px from the card's edge."
        found = replies.notes(
            'Clicks this week.\n\n```view ad-results\n{"clicks": 12}\n```',
            "/hermes",
            "ada",
            self.call({"ok": True, "notes": [note]}),
        )
        self.assertEqual(found.splitlines(), [replies.HEADING, f"- {note}"])

    def test_a_reply_is_checked_before_it_is_sent_with_its_pages_drawn(self):
        note = '::preview{file="board.html"} shows, but at 343 px wide in the dark theme it is 80 px wider than its card.'
        drawn = "Drawn at a phone's width in light and dark, and measured: board.html."
        found = replies.checked(
            "/hermes",
            "ada",
            '::preview{file="board.html"}',
            "s1",
            self.call({"ok": True, "notes": [note], "pages": drawn}),
        )
        self.assertEqual(found, {"ok": True, "correct": [note], "pages": drawn})
        sent = {"text": '::preview{file="board.html"}', "draw": True}
        self.assertEqual(self.calls, [("check", "ada", sent, "replies")])
        self.assertEqual(self.session, "s1", "the server finds whose app draws by the session")
        refused = {"ok": False, "error": "unreachable"}
        self.assertEqual(replies.checked("/hermes", "ada", "Hi", "s1", self.call(refused)), refused)

    def test_a_plain_reply_a_messaging_platform_or_a_stopped_server_adds_nothing(self):
        self.assertIsNone(replies.notes("All done.", "/hermes", "ada", self.call({"ok": True})))
        self.assertEqual(self.calls, [])
        stopped = self.call({"ok": False, "error": "unreachable"})
        self.assertIsNone(replies.notes("MEDIA:/tmp/x.pdf", "/hermes", "ada", stopped))
        self.assertIsNone(replies.check(platform="telegram", conversation_history=HISTORY))


if __name__ == "__main__":
    unittest.main()
