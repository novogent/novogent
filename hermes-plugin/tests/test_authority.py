"""Policy checks at the registered turn and tool hooks, with temporary homes and a local stub."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module, registrations

company = module("company")
REVISION = "3af330d2-dc1a-47b6-a943-bc967721cd6d"
NEXT = "1b1b8c76-b651-42c6-aeac-088f1e7a9154"
ALLOW = {"ok": True, "result": {"allowed": True}}


class AuthorityTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        folder = self.root / "novogent"
        folder.mkdir()
        self.grant = folder / "authority.json"
        self.held = folder / "held-sends.json"
        self.enterContext(mock.patch.object(company, "_root", return_value=self.root))
        self.enterContext(mock.patch.object(company, "_profile", return_value="ada"))
        self.server = self.enterContext(mock.patch.object(company, "call_server", return_value=ALLOW))
        hooks = registrations().hooks
        self.turn = hooks["pre_llm_call"][0]
        self.tool = hooks["pre_tool_call"][0]

    def publish(self, revision=REVISION, hold=False):
        self.grant.write_text(json.dumps({"revision": revision, "hold": hold}), encoding="utf-8")
        self.held.write_text(json.dumps({"hold": hold}), encoding="utf-8")

    def blocked(self, verdict):
        self.assertEqual(verdict["action"], "block")
        self.assertTrue(verdict["message"].strip())
        self.assertNotIn("server detail", verdict["message"])

    def test_a_budget_stop_also_blocks_tools_in_an_existing_turn(self):
        budget = module("budget")
        hooks = registrations().hooks
        self.assertIn(budget.gate, hooks["pre_llm_call"])
        self.assertIn(budget.gate, hooks["pre_tool_call"])
        with mock.patch.object(budget, "_home", return_value=self.root):
            self.assertIsNone(budget.gate(tool_name="read_file"))
            stop = self.root / "novogent" / budget.STOP_FILE
            stop.write_text("{}", encoding="utf-8")
            self.blocked(budget.gate(tool_name="read_file"))

    def test_a_home_without_a_grant_keeps_its_existing_behavior(self):
        self.held.write_text('{"hold":true}', encoding="utf-8")
        self.assertIsNone(self.turn())
        self.assertIsNone(self.tool(tool_name="discord"))
        self.server.assert_not_called()

    def test_each_turn_and_tool_checks_the_current_profile_and_revision(self):
        self.publish(hold=True)
        self.assertIsNone(self.turn(session_id="warm", platform="cron", profile="other"))
        self.assertIsNone(self.tool(session_id="warm", tool_name="read_file", args={"path": "notes"}))
        self.publish(NEXT)
        self.assertIsNone(self.turn(session_id="warm"))
        self.assertEqual(
            self.server.call_args_list,
            [
                mock.call(
                    self.root, "check_authority", "ada", {"revision": revision, **starts},
                    session="warm", turn=None, run=None, timeout=mock.ANY,
                )
                for revision, starts in (
                    (REVISION, {"starts": True}), (REVISION, {}), (NEXT, {"starts": True}),
                )
            ],
        )
        # A busy server's late answer still counts, and Hermes gives up on a hook after 30 s.
        for call in self.server.call_args_list:
            self.assertTrue(10 < call.kwargs["timeout"] <= module("authority").SETTLE_S)

    def test_a_start_past_the_owners_limit_ends_with_the_reason_and_no_model_call(self):
        self.publish()
        self.server.return_value = {"ok": True, "result": {"allowed": False, "waits": "Wait until noon."}}
        self.assertEqual(self.turn(session_id="run"), {"action": "block", "message": "Wait until noon."})
        self.server.return_value = {"ok": True, "result": {"allowed": False, "waits": " "}}
        self.assertEqual(
            self.turn(session_id="run")["message"], module("authority").REFUSAL,
        )

    def test_an_ordinary_turn_without_a_grant_waits_only_briefly(self):
        (self.root / "novogent" / company.channel.CHANNEL_FILE).write_text("{}", encoding="utf-8")
        self.assertIsNone(self.turn(session_id="warm"))
        self.assertEqual(self.server.call_args.kwargs["timeout"], 5)

    def test_missing_inconsistent_and_malformed_files_never_authorize_work(self):
        self.publish()
        self.held.unlink()
        self.blocked(self.turn())
        for content in ('{"hold":true}', '{"hold":0}', '{"hold":false,"extra":1}', "not json"):
            self.held.write_text(content, encoding="utf-8")
            self.blocked(self.tool())
        self.publish()
        for content in (
            "null", "not json", "{}", '{"revision":"invalid","hold":false}',
            json.dumps({"revision": REVISION, "hold": 0}),
            json.dumps({"revision": REVISION, "hold": False, "extra": True}),
            '{"revision":"' + REVISION + '","hold":true,"hold":false}',
        ):
            self.grant.write_text(content, encoding="utf-8")
            self.blocked(self.turn())
        self.grant.unlink()
        self.grant.symlink_to(self.root / "missing")
        self.blocked(self.tool())
        self.server.assert_not_called()

    def test_an_unreadable_grant_blocks_instead_of_skipping_the_hook(self):
        self.publish()
        with mock.patch.object(Path, "read_text", side_effect=PermissionError("server detail")):
            self.blocked(self.turn())
            self.blocked(self.tool())
        self.server.assert_not_called()

    def test_a_grant_is_never_reused_after_revocation_or_a_channel_failure(self):
        self.publish()
        self.assertIsNone(self.turn(session_id="warm"))
        for answer in (
            {"ok": False, "error": "server detail"},
            {"ok": True, "result": {"allowed": False}},
            {"ok": True, "result": {"allowed": 1}},
            {"ok": 1, "result": {"allowed": True}},
            {"ok": True, "result": {"allowed": True, "extra": True}},
            {**ALLOW, "error": "server detail"},
            None,
        ):
            self.server.return_value = answer
            self.blocked(self.tool(session_id="warm"))
            self.blocked(self.turn(session_id="warm"))
        self.server.side_effect = TimeoutError("server detail")
        self.blocked(self.turn())
        self.blocked(self.tool())

    def test_a_verdict_cannot_cross_a_policy_change_during_the_call(self):
        for change in (
            lambda: self.publish(NEXT),
            lambda: self.publish(hold=True),
            lambda: self.held.write_text('{"hold":true}', encoding="utf-8"),
            self.grant.unlink,
        ):
            answers = iter((ALLOW, {"ok": True, "result": {"allowed": False}}))

            def changed(*_args, **_kwargs):
                change()
                return next(answers)

            self.publish()
            self.server.side_effect = changed
            self.blocked(self.tool())

    def test_a_call_waits_for_a_change_that_is_being_published(self):
        changing = {"ok": True, "result": {"allowed": False, "changing": True}}
        self.publish()

        def published(_root, _name, _profile, args, **_kwargs):
            if args["revision"] == NEXT:
                return ALLOW
            self.publish(NEXT)
            return changing

        self.server.side_effect = published
        self.assertIsNone(self.turn(session_id="warm"))
        self.server.side_effect = None
        self.server.return_value = changing
        with mock.patch.object(module("authority"), "SETTLE_S", 0.5):
            self.blocked(self.turn(session_id="warm"))


if __name__ == "__main__":
    unittest.main()
