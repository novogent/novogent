"""The chat section reaches the sessions read in Novogent and stays out of messaging and cron runs."""

import importlib.util
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("novogent_plugin_chat", PLUGIN_DIR / "chat.py")
chat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(chat)


class ChatSection(unittest.TestCase):
    def test_a_bot_chat_learns_how_to_hand_over_a_file(self):
        text = chat.section({"platform": "local", "session_id": "s1"})
        self.assertIn("MEDIA:/absolute/path", text)
        self.assertIn("Raw HTML in the reply shows as plain text", text)

    def test_a_bot_chat_learns_maths_diagrams_and_live_previews(self):
        text = chat.section({"platform": "local"})
        self.assertIn("$$...$$", text)
        self.assertIn("```mermaid", text)
        self.assertIn('::preview{file="path.html"}', text)
        self.assertIn("```view <name>", text)
        self.assertIn("data-hermes-send", text)
        self.assertIn("[Model settings](/settings/models)", text)

    def test_a_telegram_chat_or_a_cron_run_gets_no_section(self):
        self.assertEqual(chat.section({"platform": "telegram"}), "")
        self.assertEqual(chat.section({"platform": "cron"}), "")


if __name__ == "__main__":
    unittest.main()
