"""A Bot's tool calls as the plugin records them: a short summary, secrets hidden, sent in batches."""

import importlib
import json
import sys
import types
import unittest
from pathlib import Path
from unittest import mock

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


class ReasonTest(unittest.TestCase):
    def test_a_refusal_keeps_its_words_and_a_bare_error_code_keeps_none(self):
        self.assertEqual(actions.reason_of("Only an owner\n changes this."), "Only an owner changes this.")
        self.assertNotIn("sk-proj", actions.reason_of("refused sk-proj-abcdefghijklmnopqrstuvwxyz0123"))
        for said in (None, "", "exit 1", "exit -1", "error"):
            self.assertIsNone(actions.reason_of(said))


class RepeatTest(unittest.TestCase):
    def test_a_refused_repeat_names_its_turn_and_tries_and_no_other_refusal_does(self):
        def body(code):
            return json.dumps({"error": "Not run again", "guardrail": {"code": code, "count": 6}})

        with mock.patch.object(actions.turns, "current_run", return_value=None):
            self.assertEqual(
                actions.repeat_of("guardrail_block", body("idempotent_no_progress_steer"), "t1"),
                {"tries": 5, "turn": "t1", "run": None},
            )
            self.assertIsNone(actions.repeat_of("guardrail_block", body("loop_web_search_cap"), "t1"))
            self.assertIsNone(actions.repeat_of("plugin_block", body("idempotent_no_progress_steer"), "t1"))
            self.assertIsNone(actions.repeat_of("guardrail_block", "no json", "t1"))

    def test_a_search_or_read_its_tool_refused_counts_and_an_ordinary_failure_does_not(self):
        def tries(**said):
            found = actions.repeat_of("tool_error", json.dumps({"error": "BLOCKED", **said}), "t1")
            return found and found["tries"]

        with mock.patch.object(actions.turns, "current_run", return_value=None):
            self.assertEqual(tries(guardrail_refusal=True, already_searched=4), 3)
            self.assertEqual(tries(guardrail_refusal=True, already_read=3), 2)
            self.assertIsNone(tries(guardrail_refusal=True))
            self.assertIsNone(tries(already_read=3))
            self.assertIsNone(tries())
            self.assertIsNone(actions.repeat_of("tool_error", '["a list"]', "t1"))


class RecorderTest(unittest.TestCase):
    def test_queued_actions_go_out_per_profile_and_a_failed_send_is_dropped(self):
        sent = []

        def send(profile, batch):
            sent.append((profile, [each["tool"] for each in batch["actions"]]))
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

    def test_a_record_names_its_session_and_whether_a_person_started_the_turn(self):
        kept = []
        company = importlib.import_module("novogent_plugin.company")
        with mock.patch.object(actions._recorder, "add", lambda _profile, action: kept.append(action)), \
                mock.patch.object(company, "_profile", return_value="ada"), \
                mock.patch.object(actions.turns, "current_run", side_effect=[None, {"kind": "card", "id": "t_1"}]):
            actions.record("web_search", {}, session_id="s1", tool_call_id="c1")
            actions.record("web_search", {}, session_id="s2")
        self.assertEqual([(each["session"], each["call"], each["unattended"]) for each in kept],
                         [("s1", "c1", False), ("s2", None, True)])


class CardRunTest(unittest.TestCase):
    def test_a_cards_run_tells_its_step_and_the_words_that_reached_it_and_a_chat_does_not(self):
        kept = []
        company = importlib.import_module("novogent_plugin.company")
        card = {"kind": "card", "id": "t_1"}
        with mock.patch.object(actions._recorder, "add", lambda _profile, each, kind="actions": kept.append((kind, each))), \
                mock.patch.object(company, "_profile", return_value="ada"), \
                mock.patch.object(actions.turns, "current_run", side_effect=[card, card, card, None, None]):
            actions.begin("terminal", tool_call_id="c1")
            actions.heard("- Ece: Not Ankara, Izmir")
            actions.record("terminal", {}, tool_call_id="c1")
            actions.begin("terminal", tool_call_id="c2")
            actions.heard("- Ece: Not Ankara, Izmir")
        self.assertEqual([(kind, each["card"]) for kind, each in kept],
                         [("steps", "t_1"), ("read", "t_1"), ("actions", "t_1")])
        self.assertEqual(kept[1][1]["text"], "- Ece: Not Ankara, Izmir")

    def test_the_comments_a_run_reads_on_its_own_card_count_as_read_and_another_cards_do_not(self):
        def body(card, *said):
            return json.dumps({"task": {"id": card}, "comments": [{"author": "Ece", "body": each} for each in said]})

        kept = []
        company = importlib.import_module("novogent_plugin.company")
        card = {"kind": "card", "id": "t_1"}
        with mock.patch.object(actions._recorder, "add", lambda _profile, each, kind="actions": kept.append((kind, each))), \
                mock.patch.object(company, "_profile", return_value="ada"), \
                mock.patch.object(actions.turns, "current_run", side_effect=[card, card, None]):
            actions.record("kanban_show", {}, result=body("t_1", "x" * actions.READ_MAX, "Near the sea.\n"))
            actions.record("kanban_show", {"task_id": "t_2"}, result=body("t_2", "Not mine"))
            actions.record("kanban_show", {"task_id": "t_1"}, result=body("t_1", "From a chat"))
        self.assertEqual([each for kind, each in kept if kind == "read"],
                         [{"card": "t_1", "text": "- Ece: Near the sea."}])


if __name__ == "__main__":
    unittest.main()
