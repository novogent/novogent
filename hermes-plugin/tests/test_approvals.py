"""The patterns a person's `always` approval kept, as the plugin reports them to the server."""

import importlib
import sys
import threading
import types
import unittest
from pathlib import Path
from unittest import mock

from approval.gate import resolve_gateway_approval
from approval.gateway_wait import _await_gateway_decision
from registrations import registrations

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_approvals():
    package = types.ModuleType("novogent_plugin")
    package.__path__ = [str(PLUGIN_DIR)]
    sys.modules.setdefault("novogent_plugin", package)
    return importlib.import_module("novogent_plugin.approvals")


approvals = load_approvals()


class PatternsTest(unittest.TestCase):
    def test_the_list_wins_over_the_single_key_and_repeats_and_blanks_are_dropped(self):
        self.assertEqual(
            approvals.patterns_of("rm -rf", ["rm -rf", "", "git push --force", "rm -rf", 7]),
            ["rm -rf", "git push --force"],
        )
        self.assertEqual(approvals.patterns_of("curl | sh", None), ["curl | sh"])
        self.assertEqual(approvals.patterns_of(None, None), [])


class RecordTest(unittest.TestCase):
    def test_only_an_always_answer_with_patterns_is_sent(self):
        sent = []

        class Now:
            def __init__(self, target, args, **_kwargs):
                self.target, self.args = target, args

            def start(self):
                sent.append(self.args)

        with (
            mock.patch.object(approvals.threading, "Thread", Now),
            mock.patch("novogent_plugin.company._profile", return_value="ada"),
            mock.patch("novogent_plugin.company._root", return_value=PLUGIN_DIR),
        ):
            args = dict(pattern_key="rm -rf", session_key="s1", command="rm -rf build")
            row = {**args, "request_id": "first"}
            with mock.patch.object(approvals, "_requests", return_value=[row]):
                approvals.remember(**args)
                approvals.record(choice="once", **args)
                approvals.remember(**args)
                approvals.record(choice="always", pattern_keys=[])
                approvals.remember(**args)
                approvals.record(choice="always", **args)
                approvals.record(choice="always", **args)
        self.assertEqual(sent, [(PLUGIN_DIR, "ada", "first", ["rm -rf"])])

    def test_ambiguous_stale_or_unrelated_reports_are_not_sent(self):
        args = dict(pattern_key="remove", session_key="s1", command="cleanup")
        row = {**args, "request_id": "one"}
        with mock.patch.object(approvals.threading, "Thread") as sender:
            with mock.patch.object(approvals, "_requests", return_value=[row, {**row, "request_id": "two"}]):
                approvals.remember(**args)
                approvals.record(choice="always", **args)
            for change in ({"coalesced": True}, {"session_key": "s2"},
                           {"request_id": "two"}, {"pattern_key": "other"}):
                approvals.remember(**row)
                approvals.record(choice="always", **{**args, **change})
            sender.assert_not_called()

    def test_hermes_gateway_names_the_same_request_in_the_prompt_and_the_report(self):
        hooks = registrations().hooks
        session = "approval-test"
        shown, sent = [], []
        finished = threading.Event()

        def dispatch(name, **kwargs):
            if name in ("pre_approval_request", "post_approval_response"):
                for callback in hooks[name]:
                    callback(**kwargs)
            return []

        def notify(row):
            shown.append(row["request_id"])
            resolve_gateway_approval(session, "always", request_id=shown[0])

        def send(root, profile, request, patterns):
            sent.append((request, patterns))
            finished.set()

        with (
            mock.patch("hermes_cli.lifecycle.invoke_hook", dispatch),
            mock.patch("novogent_plugin.company._profile", return_value="ada"),
            mock.patch("novogent_plugin.company._root", return_value=PLUGIN_DIR),
            mock.patch.object(approvals, "_send", send),
        ):
            decision = _await_gateway_decision(session, notify, {"command": "example", "pattern_key": "item"})
            self.assertEqual(decision["choice"], "always")
            self.assertTrue(finished.wait(2))
        self.assertEqual(sent, [(shown[0], ["item"])])

    def test_sender_names_the_specific_request_without_the_command(self):
        with mock.patch.object(approvals, "call_server") as send:
            approvals._send(PLUGIN_DIR, "ada", "one", ["remove"])
        send.assert_called_once_with(PLUGIN_DIR, "record", "ada", {"request": "one", "patterns": ["remove"]},
                                     route="approvals", timeout=approvals.SEND_TIMEOUT_S)


if __name__ == "__main__":
    unittest.main()
