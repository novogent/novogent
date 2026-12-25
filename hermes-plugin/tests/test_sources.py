"""A send that names something its Bot has not read is held once, in every provider's shape."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module
from test_notes import PROVIDERS, request, steps, summarized

company = module("company")
sends = module("sends")
sources = module("sources")

SEND = "mcp__mail__send_email"
PAGE = "Order INV-1042 ships today. Track it at https://www.shop.example/track/7/ or ask help@shop.example."


def read(text: str) -> list[dict]:
    """A conversation in which a tool brought ``text``."""
    call = {"name": "web_extract", "arguments": "{}"}
    return [
        {"role": "user", "content": "Tell deniz@client.example where the order is"},
        {
            "role": "assistant",
            "content": "I will write to nobody@made-up.example.",
            "tool_calls": [{"id": "read_1", "type": "function", "function": call}],
        },
        {"role": "tool", "tool_call_id": "read_1", "content": json.dumps({"text": text})},
    ]


class SourcesTest(unittest.TestCase):
    def setUp(self):
        sources._conversations.clear()
        root = Path(tempfile.mkdtemp())
        (root / "novogent").mkdir()
        self.file = root / "novogent" / sources.CHECK_FILE
        self.switch(True)
        for name, answer in (("_root", root), ("_profile", "ada")):
            patch = mock.patch.object(company, name, return_value=answer)
            patch.start()
            self.addCleanup(patch.stop)

    def switch(self, on: bool):
        self.file.write_text(json.dumps({"check": on}), encoding="utf-8")

    def watch(self, rows, api_mode="chat_completions", session="s1"):
        sources.watch(request=request(api_mode, rows), session_id=session)

    def send(self, body: str, to="deniz@client.example", session="s1") -> str | None:
        """What the Bot is told instead of the send going to the server; None when it goes on."""
        with mock.patch.object(company, "call_server", return_value={"ok": True, "result": {"release": True}}):
            answer = sends.gate(tool_name=SEND, args={"to": to, "body": body}, session_id=session)
        return answer["message"] if answer else None

    def test_what_the_bot_read_goes_out_from_every_provider(self):
        for api_mode in PROVIDERS:
            with self.subTest(api_mode):
                self.watch(read(PAGE), api_mode, session=api_mode)
                body = "INV-1042: <a href='http://shop.example/track/7?from=mail'>here</a>, HELP@shop.example"
                self.assertIsNone(self.send(body, session=api_mode))

    def test_something_unread_is_held_once_with_its_names(self):
        self.watch(read(PAGE))
        body = "See https://shop.example/track/8 for #7731, or write to nobody@made-up.example."
        told = self.send(body)
        self.assertTrue(told.startswith(sources.MARK))
        for name in ("https://shop.example/track/8", "#7731", "nobody@made-up.example"):
            self.assertIn(name, told)
        self.assertNotIn("deniz@client.example", told)
        # A second call of the same step comes before the Bot has read the answer to the first.
        self.assertIsNotNone(self.send(body))
        self.watch([*read(PAGE), {"role": "tool", "tool_call_id": "send_1", "content": told}])
        self.assertIsNone(self.send(body))
        self.assertIn("track/9", self.send("See https://shop.example/track/9"))

    def test_an_address_at_the_start_of_a_line_in_a_tools_answer_is_read(self):
        self.watch(read("Contact:\nhelp@shop.example\nwww.shop.example/returns\t\u003cali@shop.example"))
        told = self.send("help@shop.example, https://shop.example/returns’a bakın")
        self.assertIsNone(told)

    def test_a_link_read_after_the_hold_goes_out(self):
        self.watch(read(PAGE))
        self.assertIsNotNone(self.send("https://shop.example/track/8"))
        self.watch(read(PAGE + " https://shop.example/track/8"))
        self.assertIsNone(self.send("https://shop.example/track/8"))

    def test_nothing_is_held_without_the_switch_or_the_list_of_sources(self):
        invented = "https://made-up.example/x"
        self.assertIsNone(self.send(invented), "no request was seen")
        self.watch(summarized([{"role": "user", "content": "Go"}, *steps(60)]))
        self.assertIsNone(self.send(invented), "its earlier part is gone")
        self.watch(read(PAGE), session="s2")
        self.switch(False)
        self.assertIsNone(self.send(invented, session="s2"))

    def test_the_list_follows_a_conversation_its_summary_gave_a_new_session(self):
        self.watch(read(PAGE))
        sources.moved(session_id="s2", old_session_id="s1")
        self.watch(summarized([*read(PAGE), *steps(60)]), session="s2")
        self.assertIsNone(self.send("https://shop.example/track/7", session="s2"))
        self.assertIsNotNone(self.send("https://made-up.example/x", session="s2"))

    def test_a_shared_document_is_checked_and_a_colour_is_no_number(self):
        self.watch(read(PAGE))
        share = {"tool_name": "mcp__docs__share_document", "session_id": "s1"}
        self.assertIsNone(sources.gate(args={"text": "<p style='color: #333333'>&#8217;</p>"}, **share))
        self.assertIsNotNone(sources.gate(args={"text": "https://made-up.example/x"}, **share))
        self.assertIsNone(
            sources.gate(tool_name="mcp__docs__list_shared", args={"q": "www.made-up.example"}, session_id="s1")
        )


if __name__ == "__main__":
    unittest.main()
