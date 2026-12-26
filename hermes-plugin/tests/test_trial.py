"""What the trial of a routine lets through, holds and does not try."""

import unittest
from types import SimpleNamespace
from unittest import mock

from registrations import module, registrations

trial = module("trial")
MCP = "tools.mcp.policy._tool_is_read_only"


def run(name: str | None):
    return mock.patch(
        "cron.execution_identity.current_cron_execution",
        return_value=None if name is None else SimpleNamespace(job_id="t1", job_name=name),
    )


class TrialTest(unittest.TestCase):
    def blocked(self, tool: str, args: dict | None = None) -> str | None:
        with run("[novogent:trial:r1] Mail"), mock.patch(MCP, return_value=False):
            answer = trial.gate(tool_name=tool, args=args or {})
        return answer["message"] if answer else None

    def test_it_reads_as_a_real_run_does(self):
        for tool, args in [
            ("web_search", {}),
            ("read_file", {"path": "a.md"}),
            ("connectors__gmail__GMAIL_FETCH_EMAILS", {}),
            ("mcp__shop__get_order", {}),
            ("cronjob_manage", {"action": "list"}),
            ("run_novogent_action", {"action": "goals.state"}),
        ]:
            with self.subTest(tool):
                self.assertIsNone(self.blocked(tool, args))

    def test_it_holds_what_sends_and_what_changes(self):
        mail = self.blocked("connectors__gmail__GMAIL_SEND_EMAIL", {"to": "a@b.example"})
        self.assertTrue(mail.startswith(trial.SEND))
        asked = self.blocked("ask_teammate", {"teammate": "bora", "message": "Hello"})
        self.assertTrue(asked.startswith(trial.SEND))
        for tool, args in [
            ("write_file", {"path": "a.md"}),
            ("mcp__shop__get_or_create_order", {}),
            ("connectors__googlesheets__GOOGLESHEETS_FIND_REPLACE", {}),
            ("mcp__shop__sync", {}),
            ("run_novogent_action", {"action": "goals.save"}),
            ("report_metric", {}),
            ("a_tool_nobody_placed", {}),
        ]:
            with self.subTest(tool):
                self.assertTrue(self.blocked(tool, args).startswith(trial.CHANGE))

    def test_it_does_not_run_what_it_cannot_judge(self):
        for tool in ("terminal", "execute_code", "browser_click", "delegate_task"):
            with self.subTest(tool):
                self.assertTrue(self.blocked(tool).startswith(trial.UNTRIED))

    def test_a_connection_that_says_it_only_reads_is_believed(self):
        with run("[novogent:trial:r1] Mail"), mock.patch(MCP, return_value=True):
            self.assertIsNone(trial.gate(tool_name="mcp__shop__overview", args={}))

    def test_a_real_run_and_a_chat_are_left_alone(self):
        for name in ("[bot:ada] Mail", None):
            with run(name):
                self.assertIsNone(trial.gate(tool_name="write_file", args={"path": "a.md"}))

    def test_no_other_gate_records_what_a_trial_holds(self):
        hooks = registrations().hooks["pre_tool_call"]
        self.assertIn(trial.gate, hooks)
        sends, work, messages, company = (module(n) for n in ("sends", "work", "messages", "company"))
        asked = mock.Mock(return_value={"ok": True, "result": {"allowed": True}})
        with (
            run("[novogent:trial:r1] Mail"),
            mock.patch.object(company, "call_server", asked),
            mock.patch.object(company, "_profile", return_value="ada"),
            mock.patch.object(company, "is_open", return_value=True),
        ):
            self.assertIsNone(sends.gate("a2a_call", {"agent": "x", "message": "Hi"}))
            self.assertIsNone(work.gate("kanban_create", {"title": "New"}))
            self.assertIsNone(messages.gate("message_agent", {"target": "bora"}))
        asked.assert_not_called()


if __name__ == "__main__":
    unittest.main()
