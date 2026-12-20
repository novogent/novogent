"""A file of a skill a summary took out of the conversation is named to the Bot, to be read again."""

import json
import unittest

from registrations import module, registrations
from test_notes import PROVIDERS, request, steps, summarized

notes = module("notes")
readings = module("readings")

FILE = "references/live-pages.md"
ARGS = {"name": "novogent:guide", "file_path": FILE}
START = {"role": "user", "content": "Make a calculator page"}


def told(text: str) -> bool:
    return f"{FILE} of novogent:guide" in text


class ReadingsTest(unittest.TestCase):
    def setUp(self):
        notes._turns.clear()
        readings._read.clear()
        text = {"success": True, "name": "novogent:guide", "file": FILE, "content": "# Live pages\n" + "Use it. " * 900}
        self.result = json.dumps(text, ensure_ascii=False)
        self.read = [
            {
                "role": "assistant",
                "content": "",
                "tool_calls": [
                    {
                        "id": "read_1",
                        "type": "function",
                        "function": {"name": "skill_view", "arguments": json.dumps(ARGS)},
                    }
                ],
            },
            {"role": "tool", "tool_call_id": "read_1", "content": self.result},
        ]
        self.hooks = registrations()
        readings.remember("skill_view", ARGS, self.result, "ok", "s1")

    def sent(self, rows, api_mode="chat_completions", session="s1"):
        """The request the plugin's middleware lets through, as text."""
        body = request(api_mode, rows)
        for middleware in self.hooks.middleware["llm_request"]:
            body = (middleware(request=body, session_id=session, turn_id="turn-1") or {}).get("request", body)
        return json.dumps(body, default=str, ensure_ascii=False)

    def test_a_file_lost_while_the_turn_runs_is_named_once_to_every_provider(self):
        rows = summarized([START, *self.read, *steps(60)])
        for api_mode in PROVIDERS:
            with self.subTest(api_mode):
                notes._turns.clear()
                self.assertFalse(told(self.sent([START, *self.read], api_mode)), "its text is still there")
                once = self.sent(rows, api_mode)
                self.assertTrue(told(once))
                self.assertEqual(once.count(f"<{readings.TAG} "), 1)
                again = self.sent([*rows, *self.read], api_mode)
                self.assertEqual(
                    again.count(f"<{readings.TAG} "), 1, "the note moves and the prompt cache is lost"
                )

    def test_the_next_turn_names_it_until_it_is_read_again(self):
        rows = summarized([START, *self.read, *steps(60)])
        # The summary gave the conversation a new session.
        readings.moved(session_id="s2", old_session_id="s1")
        note = readings.tell(session_id="s2", conversation_history=rows, turn_id="turn-2")
        self.assertTrue(told(note["context"]))
        self.assertIsNone(readings.tell(session_id="s2", conversation_history=[*rows, *self.read]))
        self.assertIsNone(readings.tell(session_id="s1", conversation_history=rows))

    def test_a_read_that_gave_no_text_is_not_kept(self):
        readings._read.clear()
        readings.remember("skill_view", ARGS, '{"success": false, "error": "No such file"}', "error", "s1")
        readings.remember("skill_view", {"name": "novogent:guide"}, self.result, "ok", "s1")
        readings.remember("skill_view", ARGS, '{"success": true, "content_returned": false}', "ok", "s1")
        self.assertIsNone(readings.tell(session_id="s1", conversation_history=[START]))


if __name__ == "__main__":
    unittest.main()
