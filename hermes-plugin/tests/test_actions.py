"""A Bot's tool calls as the plugin records them: a short summary, secrets hidden, sent in batches."""

import importlib
import sys
import types
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_actions():
    package = types.ModuleType("novogent_plugin")
    package.__path__ = [str(PLUGIN_DIR)]
    sys.modules.setdefault("novogent_plugin", package)
    return importlib.import_module("novogent_plugin.actions")


actions = load_actions()


class SummaryTest(unittest.TestCase):
    def test_a_summary_names_each_argument_in_short_and_hides_secrets(self):
        summary = actions.summarize(
            {
                "to": "ece@example.com",
                "message": "Your order ships on Friday. " * 10,
                "api_key": "abc",
                "headers": {"Authorization": "Bearer abcdefghijklmnop"},
                "note": "use sk-proj-abcdefghijklmnopqrstuvwxyz0123",
            }
        )
        self.assertIn("to: ece@example.com", summary)
        self.assertIn("api_key: [hidden]", summary)
        self.assertNotIn("abcdefghijklmnop", summary)
        self.assertNotIn("sk-proj", summary)
        self.assertLessEqual(len(summary), actions.SUMMARY_MAX)
        self.assertEqual(actions.summarize("not a mapping"), "")


class RecorderTest(unittest.TestCase):
    def test_queued_actions_go_out_per_profile_and_a_failed_send_is_dropped(self):
        sent = []

        def send(profile, batch):
            sent.append((profile, [each["tool"] for each in batch]))
            if profile == "bora":
                raise OSError("server gone")

        recorder = actions.Recorder(send)
        recorder._started = True  # no worker thread: flush delivers in this thread
        recorder.add("ada", {"tool": "web_search"})
        recorder.add("bora", {"tool": "terminal"})
        recorder.add("ada", {"tool": "send_message"})
        recorder.flush(1)
        self.assertEqual(sent, [("ada", ["web_search", "send_message"]), ("bora", ["terminal"])])
        recorder.flush(1)
        self.assertEqual(len(sent), 2, "nothing is sent twice")


if __name__ == "__main__":
    unittest.main()
