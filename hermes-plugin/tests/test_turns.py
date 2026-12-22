"""Which turn, routine or card a call names, and the guard on Hermes's own work tools."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module, registrations

company = module("company")
channel = module("channel")
turns = module("turns")
work = module("work")
REVISION = "3af330d2-dc1a-47b6-a943-bc967721cd6d"
ALLOWED = {"ok": True, "result": {"allowed": True}}
ROUTINE = {"kind": "routine", "id": "abc123"}


class TurnTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        folder = self.folder = self.root / "novogent"
        folder.mkdir()
        (folder / "server.json").write_text("{}")
        (folder / "authority.json").write_text(json.dumps({"revision": REVISION, "hold": False}))
        (folder / "held-sends.json").write_text(json.dumps({"hold": False}))
        self.enterContext(mock.patch.object(company, "_root", return_value=self.root))
        self.enterContext(mock.patch.object(company, "_profile", return_value="ada"))
        self.server = self.enterContext(mock.patch.object(company, "call_server", return_value=ALLOWED))
        self.enterContext(mock.patch.dict("os.environ", clear=False))
        self.running = self.enterContext(
            mock.patch("cron.execution_identity.current_cron_execution", return_value=None)
        )
        self.hooks = registrations().hooks

    def test_a_routine_is_the_one_hermes_says_runs(self):
        gate = self.hooks["pre_llm_call"][0]
        gate(session_id="s1", turn_id="t1")
        self.assertIsNone(self.server.call_args.kwargs["run"])
        self.running.return_value = mock.Mock(job_id="abc123")
        gate(session_id="s1", turn_id="t2")
        self.assertEqual(self.server.call_args.kwargs["run"], ROUTINE)

    def test_a_board_worker_names_its_card_and_its_helpers_do_not(self):
        with mock.patch.dict("os.environ", {"HERMES_KANBAN_TASK": "t_1"}), mock.patch(
            "agent.delegation_context.is_dispatcher_owned_worker_context", side_effect=[True, False]
        ):
            self.assertEqual(turns.current_run(), {"kind": "card", "id": "t_1"})
            self.assertIsNone(turns.current_run())

    def test_every_tool_request_carries_its_own_turn_whatever_the_model_writes(self):
        sent = []

        def execute(_args):
            sent.append(channel.CALL.get())

        turns.tool_call("run_novogent_action", {"turn": "forged"}, execute, session_id="s1", turn_id="t1")
        turns.tool_call("find_novogent_action", {}, execute, session_id="s2", turn_id="t2")
        self.assertEqual(sent, [("s1", "t1", None), ("s2", "t2", None)])
        self.assertEqual(channel.CALL.get(), (None, None, None))

    def test_the_gate_ties_a_turn_before_a_tool_that_acts_and_names_withdrawn_work(self):
        gate = self.hooks["pre_tool_call"][0]
        gate(tool_name="run_novogent_action", session_id="s1", turn_id="t1")
        self.assertEqual(self.server.call_args.args[3], {"revision": REVISION, "acts": True})
        gate(tool_name="read_file", session_id="s1", turn_id="t1")
        self.assertEqual(self.server.call_args.args[3], {"revision": REVISION})
        self.server.return_value = {"ok": True, "result": {"allowed": False, "withdrawn": True}}
        self.assertEqual(gate(tool_name="read_file")["message"], module("authority").WITHDRAWN)

    def test_a_home_without_a_grant_file_asks_only_about_what_acts_for_a_person(self):
        (self.folder / "authority.json").unlink()
        gate = self.hooks["pre_tool_call"][0]
        self.assertIsNone(gate(tool_name="read_file", session_id="s1", turn_id="t1"))
        self.server.assert_not_called()
        self.assertIsNone(gate(tool_name="run_novogent_action", session_id="s1", turn_id="t1"))
        self.assertEqual(self.server.call_args.args[3], {"revision": None, "acts": True})
        self.server.return_value = {"ok": True, "result": {"allowed": False, "withdrawn": True}}
        self.running.return_value = mock.Mock(job_id="abc123")
        started = self.hooks["pre_llm_call"][0](session_id="s1", turn_id="t2")
        self.assertEqual(self.server.call_args.kwargs["run"], ROUTINE)
        self.assertEqual(started["message"], module("authority").WITHDRAWN)
        (self.folder / "server.json").unlink()
        self.assertIsNone(gate(tool_name="read_file", session_id="s1", turn_id="t2"))

    def test_a_routine_or_card_is_asked_for_before_and_named_after(self):
        self.assertIn(work.gate, self.hooks["pre_tool_call"])
        self.assertIn(work.record, self.hooks["post_tool_call"])
        with mock.patch.object(work, "_job_id", return_value="abc123"):
            for name, args, asked in (
                ("cronjob_manage", {"action": "create"}, {"op": "may_schedule"}),
                ("cronjob_manage", {"action": "update", "job_id": "Daily"}, {"op": "may_schedule", "id": "abc123"}),
                ("kanban_create", {"assignee": "bora"}, {"op": "may_hand", "assignee": "bora"}),
            ):
                self.assertIsNone(work.gate(tool_name=name, args=args, session_id="s1", turn_id="t1"))
                self.assertEqual(self.server.call_args.args[3], asked)
                self.assertEqual(self.server.call_args.kwargs["turn"], "t1")
        self.server.reset_mock()
        self.assertIsNone(work.gate(tool_name="cronjob_manage", args={"action": "list"}))
        work.record(tool_name="cronjob_manage", args={"action": "create"}, result='{"success": false}')
        self.server.assert_not_called()
        work.record(tool_name="kanban_create", args={}, result='{"ok": true, "task_id": "t_9"}', turn_id="t1")
        self.assertEqual(self.server.call_args.args[3], {"op": "handed", "id": "t_9"})

    def test_a_card_that_is_not_the_runs_own_is_asked_for_first(self):
        for name, args, asked in (
            ("kanban_list", {}, [{"op": "may_list"}]),
            ("kanban_show", {"task_id": "t_2"}, [{"op": "may_touch", "ids": ["t_2"], "as": "use"}]),
            ("kanban_comment", {"task_id": "t_2"}, [{"op": "may_touch", "ids": ["t_2"], "as": "steer"}]),
            ("kanban_link", {"parent_id": "t_2", "child_id": "t_3"},
             [{"op": "may_touch", "ids": ["t_2", "t_3"], "as": "steer"}]),
            ("kanban_create", {"assignee": "bora", "parents": ["t_1", "t_2"]},
             [{"op": "may_touch", "ids": ["t_2"], "as": "parent"}, {"op": "may_hand", "assignee": "bora"}]),
            ("kanban_request_review", {"reviewer": "bora"}, [{"op": "may_hand", "assignee": "bora"}]),
            ("kanban_complete", {"task_id": "t_1"}, []),
            ("kanban_show", {}, []),
        ):
            self.server.reset_mock()
            with mock.patch.object(turns, "current_run", return_value={"kind": "card", "id": "t_1"}):
                self.assertIsNone(work.gate(tool_name=name, args=args, session_id="s1", turn_id="t1"))
            self.assertEqual([call.args[3] for call in self.server.call_args_list], asked, name)
        self.server.return_value = {"ok": False, "error": "No card."}
        self.assertEqual(work.gate(tool_name="kanban_show", args={"task_id": "t_2"})["message"], "No card.")

    def test_a_message_goes_only_to_bots_of_this_home_the_server_allows(self):
        messages = module("messages")
        self.assertIn(messages.gate, self.hooks["pre_tool_call"])
        reach = {"bora": (["bora"], []), "bora,mini/ada": (["bora"], ["mini/ada"])}
        with mock.patch.object(messages, "_recipients", side_effect=lambda target: reach[target]):
            call = {"tool_name": "message_agent", "session_id": "s1", "turn_id": "t1"}
            self.assertIsNone(messages.gate(args={"target": "bora"}, **call))
            self.assertEqual(self.server.call_args.args[1:], ("note_message", "ada", {"to": ["bora"]}))
            self.server.reset_mock()
            self.assertIn("mini/ada", messages.gate(args={"target": "bora,mini/ada"}, **call)["message"])
            self.assertIsNone(messages.gate(args={"cancel": "d1"}, **call))
            self.server.assert_not_called()
            self.server.return_value = {"ok": False, "error": "May not."}
            self.assertEqual(messages.gate(args={"target": "bora"}, **call)["message"], "May not.")
            self.server.side_effect = OSError
            self.assertEqual(messages.gate(args={"target": "bora"}, **call)["message"], messages.UNCHECKED)
        for deliver, refused in (("bot-chat", False), ("origin,Bot-Chat:bora", True), (["bot-chat:ada"], False),
                                 ("room:abc@ada", True)):
            verdict = messages.gate(tool_name="cronjob_manage", args={"action": "create", "deliver": deliver})
            self.assertEqual(verdict is not None, refused, deliver)

    def test_a_target_is_the_one_hermes_itself_would_reach(self):
        messages = module("messages")
        for name in ("ada", "bora"):
            (self.root / "profiles" / name).mkdir(parents=True)
            (self.root / "profiles" / name / "config.yaml").write_text("{}\n", encoding="utf-8")
        self.assertEqual(messages._recipients("@Bora, hermes"), (["bora", "default"], []))
        self.assertEqual(messages._recipients("bora,ada@mini,nobody"), (["bora"], ["ada@mini", "nobody"]))

    def test_a_refusal_or_a_lost_server_stops_the_call(self):
        call = {"tool_name": "kanban_create", "args": {"assignee": "bora"}}
        self.server.return_value = {"ok": False, "error": "May not."}
        self.assertEqual(work.gate(**call), {"action": "block", "message": "May not."})
        self.server.side_effect = OSError
        self.assertEqual(work.gate(**call), {"action": "block", "message": work.UNCHECKED})


if __name__ == "__main__":
    unittest.main()
