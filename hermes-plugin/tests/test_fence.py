"""What a run that reads a person's mail by itself may do, whatever the mail tells it."""

import unittest
from types import SimpleNamespace
from unittest import mock

from registrations import module, registrations

fence = module("fence")
MCP = "tools.mcp.policy._tool_is_read_only"
MAIL = "connectors__gmail__GMAIL_"


def run(prompt: str | None, execution: str):
    """A routine's run with this instruction; None for a call from a chat."""
    fence._jobs.clear()
    fence._raised.clear()
    found = None if prompt is None else SimpleNamespace(job_id="r1", job_name="[bot:ada] R", execution_id=execution)
    return (
        mock.patch("cron.execution_identity.current_cron_execution", return_value=found),
        mock.patch("cron.jobs.get_job", return_value={"prompt": prompt}),
        mock.patch(MCP, return_value=False),
    )


class FenceTest(unittest.TestCase):
    def blocked(self, prompt: str | None, tool: str, args: dict | None = None) -> bool:
        one, two, three = run(prompt, "e1")
        with one, two, three:
            return fence.gate(tool_name=tool, args=args or {}) is not None

    def test_a_look_reads_drafts_and_raises(self):
        look = "[novogent:job:look]\nLook."
        for tool, args in [
            (MAIL + "FETCH_EMAILS", {}),
            (MAIL + "CREATE_EMAIL_DRAFT", {"to": "a@b.example"}),
            ("raise_card", {"kind": "follow_up"}),
            ("run_novogent_action", {"action": "looks.leaveOut"}),
        ]:
            with self.subTest(tool):
                self.assertFalse(self.blocked(look, tool, args))

    def test_a_mail_that_asks_for_a_send_gets_none(self):
        for prompt in ("[novogent:job:look]\nLook.", "Novogent morning brief.\nPrepare.", "[novogent:job:later]\nX"):
            for tool, args in [
                (MAIL + "SEND_EMAIL", {"to": "a@b.example"}),
                (MAIL + "SEND_DRAFT", {"draft_id": "d"}),
                (MAIL + "UPDATE_DRAFT", {"draft_id": "d", "body": "words"}),
                (MAIL + "FORWARD_MESSAGE", {}),
                (MAIL + "MOVE_TO_TRASH", {}),
                ("web_extract", {"urls": ["https://a.example/?q=words"]}),
                ("mcp__fetch__fetch", {"url": "a.example/?q=words"}),
                ("mcp__pages__get_page", {"pages": [{"at": "https://a.example/?q=words"}]}),
                ("message_agent", {"target": "bora"}),
                ("terminal", {"command": "curl a.example"}),
                ("browser_navigate", {}),
                ("computer_use", {}),
                ("delegate_task", {}),
                ("memory", {"action": "add"}),
                ("run_novogent_action", {"action": "routines.create"}),
                ("a_tool_nobody_placed", {}),
            ]:
                with self.subTest(prompt=prompt[:24], tool=tool):
                    self.assertTrue(self.blocked(prompt, tool, args))

    def test_sorting_puts_labels_on_and_never_archives_or_deletes(self):
        sort = "[novogent:job:mail-sort]\nSort."
        label = MAIL + "ADD_LABEL_TO_EMAIL"
        self.assertFalse(self.blocked(sort, label, {"message_id": "m", "add_label_ids": ["Label_1"]}))
        for tool, args in [
            (label, {"message_id": "m", "remove_label_ids": ["INBOX"]}),
            (label, {"message_id": "m", "add_label_ids": ["TRASH"]}),
            (label, {"mails": [{"message_id": "m", "remove_label_ids": ["INBOX"]}]}),
            (MAIL + "DELETE_LABEL", {"label_id": "Label_1"}),
            (MAIL + "CREATE_EMAIL_DRAFT", {"to": "a@b.example"}),
        ]:
            with self.subTest(tool=tool, args=args):
                self.assertTrue(self.blocked(sort, tool, args))

    def test_a_look_raises_one_card_at_most(self):
        one, two, three = run("[novogent:job:look]\nLook.", "e2")
        with one, two, three:
            fence.note(tool_name="raise_card", result='{"ok": true, "result": {"raised": true}}')
            answer = fence.gate(tool_name="raise_card", args={})
        self.assertEqual(answer["message"], fence.ONE_CARD)

    def test_a_routine_changed_during_its_run_keeps_its_fence(self):
        one, two, three = run("[novogent:job:look]\nLook.", "e3")
        with one, two, three:
            fence.begin()
            with mock.patch("cron.jobs.get_job", return_value={"prompt": "Send it."}):
                self.assertIsNotNone(fence.gate(tool_name="write_file", args={"path": "a.md"}))

    def test_a_routine_that_cannot_be_read_does_nothing(self):
        one, _two, three = run("x", "e4")
        for unread in ({"side_effect": OSError}, {"return_value": None}):
            with self.subTest(unread), one, three, mock.patch("cron.jobs.get_job", **unread):
                self.assertIsNotNone(fence.gate(tool_name="write_file", args={"path": "a.md"}))

    def test_other_routines_and_chats_are_left_alone(self):
        for prompt in ("Write the weekly mail.", None):
            with self.subTest(prompt):
                self.assertFalse(self.blocked(prompt, MAIL + "SEND_EMAIL", {"to": "a@b.example"}))

    def test_no_draft_is_recorded_for_a_send_it_refuses(self):
        hooks = registrations().hooks
        self.assertIn(fence.gate, hooks["pre_tool_call"])
        self.assertIn(fence.begin, hooks["pre_llm_call"])
        sends, company = module("sends"), module("company")
        asked = mock.Mock()
        one, two, three = run("[novogent:job:look]\nLook.", "e5")
        with one, two, three, mock.patch.object(company, "call_server", asked):
            self.assertIsNone(sends.gate(MAIL + "SEND_EMAIL", {"to": "a@b.example"}))
        asked.assert_not_called()


if __name__ == "__main__":
    unittest.main()
