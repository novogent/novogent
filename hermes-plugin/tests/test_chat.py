"""The chat note reaches the conversations people have in Novogent, once, and stays out of the rest."""

import os
import unittest

from registrations import module

chat = module("chat")


class ChatNote(unittest.TestCase):
    def test_a_bot_chat_learns_what_the_chat_shows(self):
        text = chat.tell(platform="desktop", conversation_history=[])["context"]
        for part in (
            "MEDIA:/absolute/path",
            "Raw HTML in the reply shows as plain text",
            "$$...$$",
            "```mermaid",
            '::preview{file="path.html"}',
            "```view <name>",
            "data-hermes-send",
            "[Model settings](/settings/models)",
        ):
            self.assertIn(part, text)

    def test_a_conversation_that_holds_the_note_is_not_told_again(self):
        told = chat.tell(platform="desktop", conversation_history=[])["context"]
        history = [{"role": "user", "content": "Hi", "api_content": f"Hi\n\n{told}"}]
        self.assertIsNone(chat.tell(platform="desktop", conversation_history=history))

    def test_every_conversation_read_in_novogent_is_told_and_no_other(self):
        for platform in ("desktop", "tui", "local", "cli", "bot_room", ""):
            self.assertTrue(chat.read_in_novogent(platform), platform)
        for platform in ("telegram", "cron", "api_server"):
            self.assertIsNone(chat.tell(platform=platform, conversation_history=[]), platform)

    def test_a_board_task_is_not_a_conversation(self):
        os.environ["HERMES_KANBAN_TASK"] = "t1"
        self.addCleanup(os.environ.pop, "HERMES_KANBAN_TASK", None)
        self.assertFalse(chat.read_in_novogent("cli"))


if __name__ == "__main__":
    unittest.main()
