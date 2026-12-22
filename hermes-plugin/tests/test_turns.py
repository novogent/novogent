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


class SenderTest(unittest.TestCase):
    """Through Hermes's own message, source and context types, so a change of theirs shows here."""

    def sender(self, *, platform="telegram", user="4242", kind="dm", joined=False, **event):
        from gateway import session_context
        from gateway.config import Platform
        from gateway.platforms.base import MessageEvent
        from gateway.session import SessionSource

        source = SessionSource(platform=Platform(platform), chat_id="c1", chat_type=kind, user_id=user)
        message = MessageEvent(text="hi", source=source, message_id="m1")
        message._restored_native_input = True
        for name, value in event.items():
            setattr(message, name, value)
        tokens = session_context.set_session_vars(
            platform=platform, chat_id="c1", chat_type=kind, user_id=user, actor_id=user
        )
        turn = session_context._SESSION_TURN_EVENT.set(message)
        try:
            with mock.patch.object(message, "turn_client", return_value="viewer" if joined else None):
                return channel.current_sender()
        finally:
            session_context._SESSION_TURN_EVENT.reset(turn)
            session_context.clear_session_vars(tokens)

    def test_only_a_native_message_to_the_bot_alone_names_its_sender(self):
        self.assertEqual(self.sender(), {"platform": "telegram", "user": "4242", "account": "4242"})
        self.assertIsNone(self.sender(kind="group"))
        self.assertIsNone(self.sender(joined=True), "somebody wrote into the turn from another app")
        self.assertIsNone(self.sender(_restored_native_input=False), "typed in another app")
        self.assertIsNone(self.sender(internal=True), "a wake")
        self.assertIsNone(self.sender(platform="whatsapp", metadata={"whatsapp_from_owner": True}))
        self.assertIsNone(channel.current_sender(), "no turn")

    def test_whatsapp_names_the_number(self):
        found = self.sender(platform="whatsapp", user="15550100@s.whatsapp.net")
        self.assertEqual(found and found["account"], "15550100")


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
        for name in ("update_directory", "report_metric", "publish_report", "set_up_bot"):
            gate(tool_name=name, session_id="s1", turn_id="t1")
            self.assertEqual(self.server.call_args.args[3], {"revision": REVISION, "acts": True}, name)
        gate(tool_name="read_file", session_id="s1", turn_id="t1")
        self.assertEqual(self.server.call_args.args[3], {"revision": REVISION})
        self.server.return_value = {"ok": True, "result": {"allowed": False, "withdrawn": True}}
        self.assertEqual(gate(tool_name="read_file")["message"], module("authority").CHAT_WITHDRAWN)
        self.running.return_value = mock.Mock(job_id="abc123")
        self.assertEqual(gate(tool_name="read_file")["message"], module("authority").WITHDRAWN)

    def test_a_turn_nobody_may_start_any_more_is_stopped_without_a_grant_too(self):
        (self.folder / "authority.json").unlink()
        start = self.hooks["pre_llm_call"][0]
        self.assertIsNone(start(session_id="s1", turn_id="t1"))
        self.assertEqual(self.server.call_args.args[3], {"revision": None})
        self.server.return_value = {"ok": True, "result": {"allowed": False, "withdrawn": True}}
        self.assertEqual(start(session_id="s1", turn_id="t2")["message"], module("authority").CHAT_WITHDRAWN)
        # Only that answer stops it: a server that is away leaves such a home as it is.
        self.server.return_value = {"ok": False, "error": "away"}
        self.assertIsNone(start(session_id="s1", turn_id="t3"))
        self.server.side_effect = TimeoutError
        self.assertIsNone(start(session_id="s1", turn_id="t4"))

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
                ("cronjob_manage", {"action": "list"}, {"op": "may_schedule"}),
                ("cronjob_manage", {"action": "pause", "job_id": "Daily"}, {"op": "may_schedule"}),
                ("cronjob_manage", {"action": "update", "job_id": "Daily"}, {"op": "may_schedule", "id": "abc123"}),
                ("cronjob_manage", {"action": "new_one", "job_id": "Daily"}, {"op": "may_schedule", "id": "abc123"}),
                ("kanban_create", {"assignee": "bora"}, {"op": "may_hand", "assignee": "bora"}),
            ):
                self.assertIsNone(work.gate(tool_name=name, args=args, session_id="s1", turn_id="t1"))
                self.assertEqual(self.server.call_args.args[3], asked)
                self.assertEqual(self.server.call_args.kwargs["turn"], "t1")
        self.server.reset_mock()
        work.record(tool_name="cronjob_manage", args={"action": "create"}, result='{"success": false}')
        work.record(tool_name="cronjob_manage", args={"action": "run", "job_id": "Daily"}, result='{"success": true}')
        self.server.assert_not_called()
        work.record(tool_name="kanban_create", args={}, result='{"ok": true, "task_id": "t_9"}', turn_id="t1")
        self.assertEqual(self.server.call_args.args[3], {"op": "handed", "id": "t_9"})

    def test_a_routine_gets_no_program_of_the_server_from_hermess_own_tool(self):
        def asked(**args):
            return work.gate(tool_name="cronjob_manage", args=args, session_id="s1", turn_id="t1")

        for program in ({"script": "x.sh"}, {"monitor": "x.sh"}, {"no_agent": True}, {"monitor_script": "x"}):
            self.assertEqual(asked(action=" Create ", **program)["message"], work.PROGRAM)
        self.server.assert_not_called()
        for free in ({"monitor": "https://a.test"}, {"workdir": "/w"}, {"prompt": "p", "script": ""}):
            self.assertIsNone(asked(action="create", **free))
        job = {"id": "abc123", "script": "x.sh"}
        with mock.patch("cron.jobs.resolve_job_ref", return_value=job):
            # A check an owner set runs in the folder it was set for.
            self.assertEqual(asked(action="update", job_id="Daily", workdir="/w")["message"], work.PROGRAM)
            self.assertIsNone(asked(action="update", job_id="Daily", prompt="p"))

    def test_a_changed_routine_is_named_also_when_the_call_renames_it(self):
        def record(result):
            self.server.reset_mock()
            args = {"action": "update", "job_id": "Daily", "name": "Weekly", "prompt": "Other words"}
            work.record(tool_name="cronjob_manage", args=args, result=json.dumps(result), turn_id="t1")
            return [call.args[3] for call in self.server.call_args_list]

        with mock.patch.object(work, "_job_id", return_value=None):
            renamed = record({"success": True, "job": {"job_id": "abc123", "name": "Weekly"}})
        self.assertEqual(renamed, [{"op": "scheduled", "id": "abc123"}])
        # A refused change leaves the name as it was, and the gate has already moved the routine.
        with mock.patch.object(work, "_job_id", return_value="abc123"):
            self.assertEqual(record({"success": False}), [{"op": "scheduled", "id": "abc123"}])

    def test_a_run_with_words_of_its_own_names_the_routine_and_a_refusal_stops_it(self):
        def asked(**args):
            verdict = work.gate(tool_name="cronjob_manage", args={"job_id": "Daily", **args})
            return self.server.call_args.args[3], verdict

        with mock.patch.object(work, "_job_id", return_value="abc123"):
            for action in ("run", " Run_Now ", "trigger"):
                self.assertEqual(asked(action=action), ({"op": "may_schedule"}, None), "no words, no change")
                self.assertEqual(asked(action=action, prompt="Also")[0], {"op": "may_start", "id": "abc123"})
                self.assertEqual(asked(action=action, prompt=["Also"])[0], {"op": "may_start", "id": "abc123"})
            self.server.return_value = {"ok": False, "error": "Another person's."}
            verdict = asked(action="run", prompt="Also")[1]
        self.assertEqual(verdict, {"action": "block", "message": "Another person's."})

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
            ("kanban_create", {"assignee": 42}, [{"op": "may_hand", "assignee": "42"}]),
            ("kanban_request_review", {"reviewer": ["bora"]}, [{"op": "may_hand", "assignee": "['bora']"}]),
            ("kanban_complete", {"task_id": "t_1"}, []),
            *(
                (name, {"task_id": "t_2"}, [{"op": "may_touch", "ids": ["t_2"], "as": "steer"}])
                for name in ("kanban_complete", "kanban_block", "kanban_schedule", "kanban_request_review")
            ),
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
        for failures, refused in ((None, False), ("", False), ("Local", False), ("bot-chat", True),
                                  ("local,bot-chat:bora", True), (["room:abc"], True), ("telegram:1", True)):
            args = {"action": "update", "job_id": "j1", "failure_deliver": failures}
            verdict = messages.gate(tool_name="cronjob_manage", args=args)
            self.assertEqual(verdict is not None, refused, failures)

    def test_a_target_is_the_one_hermes_itself_would_reach(self):
        messages = module("messages")
        for name in ("ada", "bora"):
            (self.root / "profiles" / name).mkdir(parents=True)
            (self.root / "profiles" / name / "config.yaml").write_text("{}\n", encoding="utf-8")
        self.assertEqual(messages._recipients("@Bora, hermes"), (["bora", "default"], []))
        self.assertEqual(messages._recipients("bora,ada@mini,nobody"), (["bora"], ["ada@mini", "nobody"]))

    def test_a_message_hermes_handed_over_is_named_to_the_server(self):
        from bots.dm_delivery import _dm_delivery_id

        messages = module("messages")
        self.assertIn(messages.record, self.hooks["post_tool_call"])
        for name in ("ada", "bora", "cem"):
            (self.root / "profiles" / name).mkdir(parents=True)
            (self.root / "profiles" / name / "config.yaml").write_text("{}\n", encoding="utf-8")
        one, two = _dm_delivery_id("/tmp/one"), _dm_delivery_id("/tmp/two")

        def named(result, **args):
            self.server.reset_mock()
            messages.record(
                tool_name="message_agent", args={"target": "bora", **args}, result=json.dumps(result),
                session_id="s1", turn_id="t1",
            )
            for call in self.server.call_args_list:
                self.assertEqual(call.args[1:3], ("note_delivery", "ada"))
                self.assertEqual((call.kwargs["session"], call.kwargs["turn"]), ("s1", "t1"))
            return [(call.args[3]["to"], call.args[3]["delivery"]) for call in self.server.call_args_list]

        sent = {"status": "queued", "delivery_id": one, "to": "@bora"}
        self.assertEqual(named(sent), [("bora", one)])
        self.assertEqual(named({"status": "ambiguous", "delivery_id": one, "error": "?"}), [("bora", one)])
        several = [sent, {"to": "@cem", "error": "No."}, {**sent, "to": "@hermes", "delivery_id": two}]
        self.assertEqual(named({"status": "queued", "fan_out": several}), [("bora", one), ("default", two)])
        self.assertEqual(named({"reason": "runtime_unavailable", "delivery_id": one, "error": "NOT sent"}), [])
        self.assertEqual(named({"error": "Refused."}), [])
        self.assertEqual(named({**sent, "delivery_id": one[:32]}), [], "relayed to another computer")
        self.assertEqual(named({**sent, "status": "cancelled"}, cancel=one), [])

    def test_a_refusal_or_a_lost_server_stops_the_call(self):
        call = {"tool_name": "kanban_create", "args": {"assignee": "bora"}}
        self.server.return_value = {"ok": False, "error": "May not."}
        self.assertEqual(work.gate(**call), {"action": "block", "message": "May not."})
        self.server.side_effect = OSError
        self.assertEqual(work.gate(**call), {"action": "block", "message": work.UNCHECKED})


if __name__ == "__main__":
    unittest.main()
