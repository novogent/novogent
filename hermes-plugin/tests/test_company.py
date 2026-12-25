"""The company files and the company tools' channel, against a real HTTP server on 127.0.0.1."""

import json
import os
import runpy
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock
from uuid import UUID

from registrations import module, registrations

company = module("company")
TOKEN = "A" * 43
OTHER = "B" * 42 + "A"


class Server:
    """Answers the tool route as the Novogent server does, recording each call."""

    def __init__(self, token=TOKEN):
        self.calls = []
        self.redirect = None
        server = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                server.calls.append((self.path, self.headers.get("authorization"), None))
                self._answer(405, {"ok": False})

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["content-length"])))
                server.calls.append((self.path, self.headers.get("authorization"), body))
                if self.headers.get("authorization") != f"Bearer {token}":
                    self._answer(401, {"ok": False, "error": "The Novogent token is missing or out of date."})
                elif server.redirect:
                    code, location = server.redirect
                    self.send_response(code)
                    self.send_header("Location", location)
                    self.end_headers()
                else:
                    self._answer(200, {"ok": True, "result": {"id": "d1", "recorded": True}})

            def _answer(self, status, body):
                data = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, *_args):
                pass

        self.http = HTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.http.server_address[1]
        self.origin = f"http://127.0.0.1:{self.port}"
        threading.Thread(target=self.http.serve_forever, daemon=True).start()

    def close(self):
        self.http.shutdown()
        self.http.server_close()


class CompanyTest(unittest.TestCase):
    def setUp(self):
        self.root = self.new_root()
        self.group_title = self.enterContext(mock.patch.object(company, "_group_title", return_value=None))

    def new_root(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        (root / "novogent").mkdir()
        return root

    def channel(self, url, token=TOKEN, root=None):
        file = (root or self.root) / "novogent" / "server.json"
        file.write_text(json.dumps({"url": url, "token": token, "pid": os.getpid()}))

    def test_a_file_for_every_bot_is_empty_before_the_server_wrote_it(self):
        self.assertEqual(company.read_text(self.root, company.POLICY_FILE), "")
        (self.root / "novogent" / "operating-policy.md").write_text("# Operating policy\n", encoding="utf-8")
        self.assertEqual(company.read_text(self.root, company.POLICY_FILE), "# Operating policy\n")

    def test_a_file_with_a_part_for_each_bot_gives_the_calling_bot_its_own(self):
        ratings = self.root / "novogent" / company.RATINGS_FILE
        self.assertEqual(company.read_own_section(self.root, company.RATINGS_FILE, "ada"), "")
        ratings.write_text(json.dumps({"ada": "## How people took your cards\n", "bora": "x"}))
        self.assertEqual(
            company.read_own_section(self.root, company.RATINGS_FILE, "ada"),
            "## How people took your cards\n",
        )
        self.assertEqual(company.read_own_section(self.root, company.RATINGS_FILE, "basil"), "")
        ratings.write_text("not json")
        self.assertEqual(company.read_own_section(self.root, company.RATINGS_FILE, "ada"), "")

    def test_a_directory_entry_is_one_text_the_bot_writes_whole(self):
        parameters = company.UPDATE_DIRECTORY["parameters"]
        self.assertEqual(parameters["required"], ["keeps"])
        self.assertEqual(parameters["properties"]["keeps"]["maxLength"], 600)
        self.assertFalse(parameters["additionalProperties"])

    def test_a_call_reaches_the_server_with_the_token_and_the_calling_profile(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(f"http://127.0.0.1:{server.port}")
        answer = company.call_server(self.root, "record_decision", "ada", {"title": "Chose a host"})
        self.assertEqual(answer, {"ok": True, "result": {"id": "d1", "recorded": True}})
        path, authorization, body = server.calls[0]
        self.assertEqual(path, "/plugin/tools/record_decision")
        self.assertEqual(authorization, f"Bearer {TOKEN}")
        self.assertEqual(UUID(body["event_id"]).version, 4)
        self.assertEqual(
            body, {"profile": "ada", "args": {"title": "Chose a host"}, "event_id": body["event_id"]}
        )

    def test_session_and_decision_identity_come_from_hermes(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(server.origin)
        (self.root / "novogent" / "held-sends.json").write_text(json.dumps({"hold": True}))
        args = {"session_id": "forged", "session": "forged", "event_id": "forged", "tool_call_id": "forged"}
        with mock.patch.object(company, "_root", return_value=self.root), mock.patch.object(
            company, "_profile", return_value="ada"
        ):
            for name in ("record_decision", "escalate", "ask_review"):
                getattr(company, name)(args, session_id="s1")
            module("computer").ask_to_take_over(args, session_id="s1")
            module("sends").gate(tool_name="a2a_call", args=args, session_id="s1")
            company.record_decision(args)

        self.assertEqual(
            [path.rsplit("/", 1)[1] for path, _, _ in server.calls],
            ["record_decision", "escalate", "ask_review", "ask_to_take_over", "hold_send", "record_decision"],
        )
        self.assertEqual([body.get("session") for _, _, body in server.calls], ["s1"] * 5 + [None])
        for index, (_, _, body) in enumerate(server.calls):
            if index in (3, 4):
                self.assertNotIn("event_id", body)
            else:
                self.assertEqual(UUID(body["event_id"]).version, 4)

    def test_what_a_bot_raises_in_a_group_names_the_group_or_is_not_sent(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(server.origin)
        self.group_title.return_value = "Group: r1"
        company.call_server(self.root, "escalate", "ada", {}, session="seat")
        company.call_server(self.root, "report_metric", "ada", {}, session="seat")
        self.assertEqual([body.get("session_title") for _, _, body in server.calls], ["Group: r1", None])
        self.group_title.side_effect = OSError
        answer = company.call_server(self.root, "hold_send", "ada", {}, session="seat")
        self.assertEqual(answer, {"ok": False, "error": company.UNPLACED})
        self.assertEqual(len(server.calls), 2)

    def test_only_a_replay_of_the_same_hermes_call_reuses_its_event(self):
        self.assertIn(module("turns").tool_call, registrations().middleware["tool_execution"])
        server = Server()
        self.addCleanup(server.close)
        self.channel(server.origin)

        def dispatch(name="escalate", session="s1", call="call-1", turn="t1"):
            def execute(args):
                return company.call_server(self.root, name, "ada", args, session=session)

            module("turns").tool_call(
                tool_name=name, args={}, next_call=execute, session_id=session, turn_id=turn,
                tool_call_id=call,
            )
            return server.calls[-1][2]["event_id"]

        event = dispatch()
        self.assertEqual(UUID(event).version, 4)
        self.assertEqual(dispatch(), event)
        self.assertNotEqual(dispatch(session="s2"), event)
        self.assertNotEqual(dispatch(name="ask_review"), event)
        self.assertNotEqual(dispatch(turn="t2"), event)
        self.assertNotEqual(dispatch(call="call-2"), event)
        self.assertNotEqual(dispatch(call=""), dispatch(call=""))
        company.call_server(self.root, "escalate", "ada", {}, session="s1")
        self.assertNotEqual(server.calls[-1][2]["event_id"], event)

    def test_a_call_names_its_session_when_it_has_one(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(f"http://127.0.0.1:{server.port}")
        company.call_server(self.root, "ask_teammate", "ada", {"teammate": "bora"}, session="s1")
        self.assertEqual(server.calls[0][2], {"profile": "ada", "args": {"teammate": "bora"}, "session": "s1"})

    def test_a_refused_call_carries_the_servers_words(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(server.origin, token=OTHER)
        answer = company.call_server(self.root, "record_decision", "ada", {"title": "x"})
        self.assertEqual(answer, {"ok": False, "error": "The Novogent token is missing or out of date."})

    def test_no_server_is_a_refusal_the_bot_can_carry_on_from(self):
        answer = company.call_server(self.root, "record_decision", "ada", {"title": "x"})
        self.assertEqual(answer, {"ok": False, "error": company.UNREACHABLE})
        server = Server()
        port = server.port
        server.close()
        self.channel(f"http://127.0.0.1:{port}")
        answer = company.call_server(self.root, "record_decision", "ada", {"title": "x"})
        self.assertEqual(answer, {"ok": False, "error": company.UNREACHABLE})

    def test_whoever_listens_on_the_servers_port_in_its_place_is_sent_nothing(self):
        listener = socket.create_server(("127.0.0.1", 0))
        self.addCleanup(listener.close)
        ended = subprocess.Popen([sys.executable, "-c", ""])
        ended.wait()
        # The server's own process, still there after it lost its port.
        running = subprocess.Popen([sys.executable, "-c", "import sys; sys.stdin.read()"], stdin=subprocess.PIPE)
        self.addCleanup(running.communicate)
        origin = f"http://127.0.0.1:{listener.getsockname()[1]}"
        for pid in (ended.pid, running.pid, 1, None, 0, -1, "1"):
            with self.subTest(pid=pid):
                (self.root / "novogent" / "server.json").write_text(
                    json.dumps({"url": origin, "token": TOKEN, "pid": pid})
                )
                answer = company.call_server(self.root, "record_decision", "ada", {})
                self.assertEqual(answer, {"ok": False, "error": company.UNREACHABLE})
                caller, _ = listener.accept()
                with caller:
                    self.assertEqual(caller.recv(1), b"")
        # Its Bots stay under the company's rules meanwhile.
        self.assertTrue(company.is_open(self.root))

    def test_only_the_exact_loopback_origin_and_a_valid_grant_reach_the_opener(self):
        def unexpected(*_args, **_kwargs):
            self.fail("An invalid channel reached the HTTP client")

        def refused():
            answer = company.call_server(self.root, "record_decision", "ada", {}, opener=unexpected)
            self.assertEqual(answer, {"ok": False, "error": company.UNREACHABLE})

        base = "http://127.0.0.1:"
        for origin in (
            None, "http://203.0.113.9:5731", "http://localhost:5731", "https://127.0.0.1:5731",
            base, base + "0", base + "-1", base + "05731", base + "65536", base + "１２",
            base + "5731@other.invalid", base + "5731/", base + "5731/path",
            base + "5731?query", base + "5731#fragment", base + "5731\n",
        ):
            with self.subTest(origin=origin):
                self.channel(origin)
                refused()
        url = base + "5731"
        (self.root / "novogent" / "server.json").write_text(json.dumps({"url": url, "pid": os.getpid()}))
        refused()
        for token in (None, 42, "", TOKEN[:-1], TOKEN + "A", TOKEN[:-1] + " ", TOKEN[:-1] + "+", TOKEN + "\n"):
            self.channel(url, token)
            refused()

    def test_a_redirect_never_reaches_another_channel(self):
        owner = Server()
        self.addCleanup(owner.close)
        other = Server(OTHER)
        self.addCleanup(other.close)
        self.channel(owner.origin)
        for code in (301, 302, 303, 307, 308):
            with self.subTest(code=code):
                owner.redirect = (code, other.origin + "/plugin/tools/record_decision")
                answer = company.call_server(self.root, "record_decision", "ada", {})
                self.assertEqual(answer, {"ok": False, "error": company.UNREACHABLE})
                self.assertEqual(len(other.calls), 0)
        self.assertEqual(len(owner.calls), 5)

    def test_two_roots_with_the_same_profile_use_only_their_own_server_even_with_a_proxy(self):
        first = Server()
        self.addCleanup(first.close)
        second = Server(OTHER)
        self.addCleanup(second.close)
        other_root = self.new_root()
        self.channel(first.origin)
        self.channel(second.origin, OTHER, other_root)
        # urllib reads the proxy settings when the plugin loads its opener.
        with mock.patch.dict(os.environ, {"http_proxy": second.origin, "no_proxy": ""}):
            call = runpy.run_path(module("channel").__file__)["call_server"]
            for root in (self.root, other_root, self.root):
                answer = call(root, "record_decision", "ada", {})
                self.assertTrue(answer["ok"])
        self.assertEqual(len(first.calls), 2)
        self.assertEqual(len(second.calls), 1)
        for server in (first, second):
            self.assertEqual(server.calls[0][0], "/plugin/tools/record_decision")
            body = server.calls[0][2]
            self.assertEqual(UUID(body["event_id"]).version, 4)
            self.assertEqual(body, {"profile": "ada", "args": {}, "event_id": body["event_id"]})

    def test_the_schema_needs_a_title_and_takes_nothing_else(self):
        parameters = company.RECORD_DECISION["parameters"]
        self.assertEqual(parameters["required"], ["title"])
        self.assertFalse(parameters["additionalProperties"])

    def test_an_escalation_needs_its_title_cost_and_deadline(self):
        parameters = company.ESCALATE["parameters"]
        self.assertEqual(
            set(parameters["required"]),
            {"title", "cost_of_waiting", "deadline_minutes"},
        )
        self.assertEqual(parameters["properties"]["options"]["minItems"], 2)
        # Silence settles a question only where the Bot says it is about none of the others.
        self.assertIn("none", parameters["properties"]["about"]["enum"])
        self.assertIn("spending", parameters["properties"]["about"]["enum"])
        # The call an owner may allow reaches the server only through these two.
        self.assertEqual(parameters["properties"]["action"]["maxLength"], 100)
        self.assertEqual(parameters["properties"]["input"]["type"], "object")
        self.assertFalse(parameters["additionalProperties"])
        self.assertEqual(company.FIND_PRECEDENT["parameters"]["required"], ["query"])

    def test_every_decision_tool_takes_an_amount_as_a_sum_and_its_currency_code(self):
        for tool in (company.RECORD_DECISION, company.ESCALATE, company.ASK_REVIEW):
            amount = tool["parameters"]["properties"]["amount"]
            self.assertEqual(amount["required"], ["value", "currency"])
            self.assertEqual(amount["properties"]["currency"]["pattern"], "^[A-Z]{3}$")
            self.assertNotIn("amount", tool["parameters"].get("required", []))

    def test_a_review_needs_its_title_and_one_to_eight_options_each_with_a_label(self):
        parameters = company.ASK_REVIEW["parameters"]
        self.assertEqual(set(parameters["required"]), {"title", "items"})
        items = parameters["properties"]["items"]
        self.assertEqual((items["minItems"], items["maxItems"]), (1, 8))
        self.assertEqual(items["items"]["required"], ["label"])
        self.assertFalse(items["items"]["additionalProperties"])
        self.assertFalse(parameters["additionalProperties"])

    def test_a_metric_names_its_goal_value_and_file_and_work_names_its_bot(self):
        metric = company.REPORT_METRIC["parameters"]
        self.assertEqual(set(metric["required"]), {"goal", "value", "source_file"})
        self.assertFalse(metric["additionalProperties"])
        work = company.ASSIGN_WORK["parameters"]
        self.assertEqual(work["required"], ["title"])
        self.assertEqual(set(work["properties"]["parts"]["items"]["required"]), {"assignee", "title", "body"})
        self.assertEqual(work["properties"]["goal_mode"]["type"], "boolean")
        self.assertFalse(work["additionalProperties"])

    def test_a_report_needs_its_title_and_body_names_one_of_three_kinds_and_may_name_its_card(self):
        parameters = company.PUBLISH_REPORT["parameters"]
        self.assertEqual(set(parameters["required"]), {"title", "body"})
        self.assertEqual(
            parameters["properties"]["kind"]["enum"], ["weekly_review", "nightly_review", "report"]
        )
        self.assertEqual(parameters["properties"]["card_id"]["type"], "string")
        self.assertFalse(parameters["additionalProperties"])

    def test_a_card_names_its_kind_and_title_and_takes_nothing_else(self):
        parameters = company.RAISE_CARD["parameters"]
        self.assertEqual(set(parameters["required"]), {"kind", "title"})
        self.assertEqual(parameters["properties"]["kind"]["enum"], ["brief", "follow_up", "deadline"])
        self.assertFalse(parameters["additionalProperties"])
        self.assertEqual(parameters["properties"]["why"]["maxLength"], 400)
        self.assertEqual(parameters["properties"]["replies"]["maxItems"], 3)
        sources = parameters["properties"]["sources"]
        self.assertEqual(sources["maxItems"], 5)
        self.assertEqual(set(sources["items"]["required"]), {"title", "link"})

    def test_each_company_tool_calls_its_own_route(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(f"http://127.0.0.1:{server.port}")
        tools = (
            "escalate",
            "find_precedent",
            "report_metric",
            "assign_work",
            "publish_report",
            "raise_card",
            "update_directory",
        )
        for tool in tools:
            company.call_server(self.root, tool, "ada", {"title": "x"})
        self.assertEqual(
            [path for path, _, _ in server.calls],
            [f"/plugin/tools/{tool}" for tool in tools],
        )

    def test_handing_work_over_follows_the_card_or_says_the_chat_is_not_told(self):
        made = {"ok": True, "result": {"card_id": "t_1", "message": "On the board."}}
        original_call, original_follow = company.call_server, company._follow_card
        self.addCleanup(setattr, company, "call_server", original_call)
        self.addCleanup(setattr, company, "_follow_card", original_follow)
        company.call_server = lambda *_args, **_kwargs: json.loads(json.dumps(made))
        company._follow_card = lambda card_id: card_id == "t_1"
        followed = json.loads(company.assign_work({"assignee": "bora", "title": "x", "body": "y"}))
        self.assertEqual(followed["result"]["follows"], True)
        self.assertEqual(followed["result"]["message"], "On the board.")
        company._follow_card = lambda _card_id: False
        unfollowed = json.loads(company.assign_work({"assignee": "bora", "title": "x", "body": "y"}))
        self.assertEqual(unfollowed["result"]["follows"], False)
        self.assertIn("not told", unfollowed["result"]["message"])

    def test_work_in_parts_is_told_by_the_server_alone(self):
        made = {"ok": True, "result": {"plan_id": "plan-1", "message": "On the board."}}
        with (
            mock.patch.object(company, "call_server", return_value=made),
            mock.patch.object(company, "_follow_card") as follow,
        ):
            answer = json.loads(company.assign_work({"title": "x", "parts": []}))
        follow.assert_not_called()
        self.assertEqual(answer, made)

    def test_a_lost_answer_to_assign_work_asks_for_the_same_call_again(self):
        with mock.patch.object(company, "call_server", return_value={"ok": False, "error": company.UNREACHABLE}):
            answer = json.loads(company.assign_work({"assignee": "bora", "title": "x", "body": "y"}))
        self.assertFalse(answer["ok"])
        self.assertIn("exactly the same arguments", answer["error"])
        self.assertNotIn("nothing was recorded", answer["error"])

    def test_the_installed_hermes_has_the_subscription_assign_work_reuses(self):
        try:
            from tools.kanban_tools import _maybe_auto_subscribe
        except ImportError:
            self.skipTest("runs in Hermes's Python only")
        self.assertTrue(callable(_maybe_auto_subscribe))


if __name__ == "__main__":
    unittest.main()
