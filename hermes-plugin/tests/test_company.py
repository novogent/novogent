"""The policy section and the company tools' channel, against a real HTTP server on 127.0.0.1."""

import importlib
import json
import sys
import tempfile
import threading
import types
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_company():
    # company.py imports channel.py relatively, so it loads inside a package as Hermes loads it,
    # without running the plugin's __init__.py.
    package = types.ModuleType("novogent_plugin")
    package.__path__ = [str(PLUGIN_DIR)]
    sys.modules.setdefault("novogent_plugin", package)
    return importlib.import_module("novogent_plugin.company")


company = load_company()
TOKEN = "t0k3n"


class Server:
    """Answers the tool route as the Novogent server does, recording each call."""

    def __init__(self):
        self.calls = []
        server = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["content-length"])))
                server.calls.append((self.path, self.headers.get("authorization"), body))
                if self.headers.get("authorization") != f"Bearer {TOKEN}":
                    self._answer(401, {"ok": False, "error": "The Novogent token is missing or out of date."})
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
        threading.Thread(target=self.http.serve_forever, daemon=True).start()

    def close(self):
        self.http.shutdown()
        self.http.server_close()


class CompanyTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        (self.root / "novogent").mkdir()

    def channel(self, url, token=TOKEN):
        (self.root / "novogent" / "server.json").write_text(json.dumps({"url": url, "token": token}))

    def test_the_section_is_the_policy_the_server_wrote_and_empty_before_it_wrote_one(self):
        self.assertEqual(company.read_policy(self.root), "")
        (self.root / "novogent" / "operating-policy.md").write_text("# Operating policy\n", encoding="utf-8")
        self.assertEqual(company.read_policy(self.root), "# Operating policy\n")

    def test_the_conduct_section_is_the_file_the_server_wrote_and_is_never_the_one_dropped(self):
        self.assertEqual(company.read_conduct(self.root), "")
        (self.root / "novogent" / "conduct.md").write_text("# Working with people\n", encoding="utf-8")
        self.assertEqual(company.read_conduct(self.root), "# Working with people\n")
        self.assertLess(company.CONDUCT_SECTION, "novogent.operating-policy")

    def test_the_goals_section_is_the_file_the_server_wrote_and_sorts_after_the_policy(self):
        self.assertEqual(company.read_goals(self.root), "")
        (self.root / "novogent" / "goals.md").write_text("# Company goals\n", encoding="utf-8")
        self.assertEqual(company.read_goals(self.root), "# Company goals\n")
        # Hermes renders sections sorted by id and drops what passes its total; the policy goes first.
        self.assertLess("novogent.operating-policy", company.GOALS_SECTION)
        self.assertLessEqual(4000 + company.GOALS_MAX_CHARS, 8000 - 400)

    def test_the_role_section_is_the_calling_bots_own_place(self):
        roles = self.root / "novogent" / "roles.json"
        roles.write_text(json.dumps({"ada": "## Your place in the company\nYou report to Deniz."}))
        self.assertEqual(
            company.read_own_section(self.root, company.ROLES_FILE, "ada"),
            "## Your place in the company\nYou report to Deniz.",
        )
        self.assertEqual(company.read_own_section(self.root, company.ROLES_FILE, "bora"), "")
        # A Bot's own place is short, and Hermes keeps it before the goals give way.
        self.assertLess("novogent.operating-policy", company.ROLE_SECTION)
        self.assertLess(company.ROLE_SECTION, company.GOALS_SECTION)

    def test_the_card_section_is_the_calling_bots_own_and_sorts_after_the_goals(self):
        self.assertEqual(company.read_card_ratings(self.root, "ada"), "")
        ratings = self.root / "novogent" / "card-ratings.json"
        ratings.write_text(json.dumps({"ada": "## How people took your cards\n", "bora": "x"}))
        self.assertEqual(company.read_card_ratings(self.root, "ada"), "## How people took your cards\n")
        self.assertEqual(company.read_card_ratings(self.root, "basil"), "")
        ratings.write_text("not json")
        self.assertEqual(company.read_card_ratings(self.root, "ada"), "")
        # The section Hermes leaves out first when the prompt budget runs short.
        self.assertLess(company.GOALS_SECTION, company.CARDS_SECTION)

    def test_the_directory_section_is_the_file_the_server_wrote_between_the_goals_and_the_cards(self):
        self.assertEqual(company.read_directory(self.root), "")
        (self.root / "novogent" / "directory.md").write_text("## Who keeps what\n", encoding="utf-8")
        self.assertEqual(company.read_directory(self.root), "## Who keeps what\n")
        self.assertLess(company.GOALS_SECTION, company.DIRECTORY_SECTION)
        self.assertLess(company.DIRECTORY_SECTION, company.CARDS_SECTION)
        # The server renders the directory within the same limit (DIRECTORY_MAX_CHARS in organization.ts).
        self.assertEqual(company.DIRECTORY_MAX_CHARS, 2000)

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
        self.assertEqual(body, {"profile": "ada", "args": {"title": "Chose a host"}})

    def test_a_call_names_its_session_when_it_has_one(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(f"http://127.0.0.1:{server.port}")
        company.call_server(self.root, "ask_teammate", "ada", {"teammate": "bora"}, session="s1")
        self.assertEqual(server.calls[0][2], {"profile": "ada", "args": {"teammate": "bora"}, "session": "s1"})

    def test_a_refused_call_carries_the_servers_words(self):
        server = Server()
        self.addCleanup(server.close)
        self.channel(f"http://127.0.0.1:{server.port}", token="old")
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

    def test_a_channel_that_is_not_this_machine_is_never_called(self):
        self.channel("http://203.0.113.9:5731")
        calls = []
        answer = company.call_server(
            self.root, "record_decision", "ada", {"title": "x"}, opener=lambda *a, **k: calls.append(a)
        )
        self.assertEqual(answer, {"ok": False, "error": company.UNREACHABLE})
        self.assertEqual(calls, [])

    def test_the_schema_needs_a_title_and_takes_nothing_else(self):
        parameters = company.RECORD_DECISION["parameters"]
        self.assertEqual(parameters["required"], ["title"])
        self.assertFalse(parameters["additionalProperties"])

    def test_an_escalation_needs_its_options_recommendation_cost_silence_default_and_deadline(self):
        parameters = company.ESCALATE["parameters"]
        self.assertEqual(
            set(parameters["required"]),
            {"title", "options", "recommendation", "cost_of_waiting", "silence_default", "deadline_minutes"},
        )
        self.assertEqual(parameters["properties"]["options"]["minItems"], 2)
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
        self.assertEqual(set(work["required"]), {"assignee", "title", "body"})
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

    def test_the_installed_hermes_has_the_subscription_assign_work_reuses(self):
        try:
            from tools.kanban_tools import _maybe_auto_subscribe
        except ImportError:
            self.skipTest("runs in Hermes's Python only")
        self.assertTrue(callable(_maybe_auto_subscribe))


if __name__ == "__main__":
    unittest.main()
