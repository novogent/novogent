"""The held-sends check against a real Hermes root on disk and a stand-in for the server."""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_sends():
    spec = importlib.util.spec_from_file_location("novogent_plugin_sends", PLUGIN_DIR / "sends.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sends = load_sends()

CALL = {"agent": "http://127.0.0.1:9/", "message": "Our quote is $1,200."}


class Server:
    """Answers `hold_send` the way the Novogent server's tool route does (`{"ok": true, "result": ...}`,
    or `{"ok": false, "error": ...}` from `call_server`), and keeps every call it got."""

    def __init__(self, result=None, error=None):
        self.answer = {"ok": False, "error": error} if error else {"ok": True, "result": result}
        self.calls = []

    def __call__(self, root, tool, profile, args, **behind):
        self.calls.append((tool, profile, args))
        self.behind = behind
        return self.answer


class CheckTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())

    def hold(self, on):
        (self.root / "novogent").mkdir(exist_ok=True)
        (self.root / "novogent" / sends.HOLD_FILE).write_text(
            json.dumps({"hold": on}), encoding="utf-8"
        )

    def test_a_hermes_of_no_company_sends_and_the_server_is_not_asked(self):
        server = Server({"held": True, "message": "Held."})
        self.assertIsNone(sends.check(self.root, "iris", "a2a_call", CALL, server))
        self.assertEqual(server.calls, [])

    def test_the_server_learns_hermess_id_of_the_call(self):
        self.hold(False)
        server = Server({"release": True})
        self.assertIsNone(sends.check(self.root, "iris", "a2a_call", CALL, server, call_id="call_1"))
        self.assertEqual(server.calls[0][2]["call"], "call_1")

    def test_a_policy_that_lets_sends_out_still_holds_what_the_server_holds(self):
        self.hold(False)
        for server in (Server({"release": True}), Server(error="Novogent is not running.")):
            self.assertIsNone(sends.check(self.root, "iris", "a2a_call", CALL, server))
            self.assertEqual(len(server.calls), 1)
        held = Server({"held": True, "message": "Held."})
        verdict = sends.check(self.root, "iris", "a2a_call", CALL, held)
        self.assertEqual(verdict, {"action": "block", "message": "Held."})

    def test_a_held_send_is_blocked_with_the_servers_words_and_its_fingerprint(self):
        self.hold(True)
        server = Server({"held": True, "id": "d1", "message": "Held as draft d1."})
        verdict = sends.check(self.root, "iris", "a2a_call", CALL, server)
        self.assertEqual(verdict, {"action": "block", "message": "Held as draft d1."})
        [(tool, profile, args)] = server.calls
        self.assertEqual((tool, profile), ("hold_send", "iris"))
        self.assertEqual(args["tool"], "a2a_call")
        self.assertEqual(args["args"], CALL)
        self.assertEqual(args["digest"], sends.digest("a2a_call", CALL))

    def test_a_send_the_person_approved_goes_through(self):
        self.hold(True)
        server = Server({"release": True})
        self.assertIsNone(sends.check(self.root, "iris", "a2a_call", CALL, server))

    def test_a_lost_reply_from_the_destination_cannot_reuse_the_release(self):
        self.hold(True)
        releases = {("iris", "s1", sends.digest("a2a_call", CALL))}
        delivered = []

        def server(root, tool, profile, args, *, session, **_behind):
            self.assertEqual(tool, "hold_send")
            key = (profile, session, args["digest"])
            if key not in releases:
                return {"ok": True, "result": {"held": True}}
            releases.remove(key)
            return {"ok": True, "result": {"release": True}}

        def send(session):
            verdict = sends.check(self.root, "iris", "a2a_call", CALL, server, session=session)
            if verdict is not None:
                return verdict
            delivered.append(CALL.copy())
            raise TimeoutError("The destination accepted the message but its reply was lost.")

        self.assertEqual(send("s2")["action"], "block")
        with self.assertRaises(TimeoutError):
            send("s1")
        self.assertEqual(send("s1")["action"], "block")
        self.assertEqual(delivered, [CALL])

    def test_a_draft_that_cannot_be_recorded_is_not_sent(self):
        self.hold(True)
        server = Server(error="Novogent is not running.")
        verdict = sends.check(self.root, "iris", "a2a_call", CALL, server)
        self.assertEqual(verdict["action"], "block")
        self.assertIn("was not sent", verdict["message"])
        self.assertIn("Novogent is not running.", verdict["message"])

    def test_an_answer_without_a_result_is_not_sent(self):
        self.hold(True)
        server = Server()
        server.answer = {"ok": True}
        verdict = sends.check(self.root, "iris", "a2a_call", CALL, server)
        self.assertEqual(verdict["action"], "block")
        self.assertIn("was not sent", verdict["message"])

    def test_only_the_actions_that_send_are_held(self):
        self.hold(True)
        server = Server({"held": True, "message": "Held."})
        self.assertIsNone(
            sends.check(self.root, "iris", "discord", {"action": "fetch_messages"}, server)
        )
        self.assertIsNone(sends.check(self.root, "iris", "web_search", {"query": "x"}, server))
        thread = {"action": "create_thread", "channel_id": "1", "name": "Launch"}
        self.assertEqual(sends.check(self.root, "iris", "discord", thread, server)["action"], "block")
        self.assertEqual(len(server.calls), 1)

    def test_a_connection_is_held_by_what_its_tool_is_called(self):
        sent = [
            ("mcp__gmail__send_email", {}),
            ("mcp__gmail__reply_to_email", {}),
            ("mcp__gmail__send_draft", {}),
            ("mcp__slack__chat_postMessage", {}),
            ("mcp__gmail__drafts_send", {}),
            ("mcp__crm__email", {"to": "a@example.com"}),
            ("mcp__calendar__update_event", {"attendees": ["a@example.com"]}),
            ("connectors__gmail__GMAIL_SEND_EMAIL", {}),
            ("connectors__slack__SLACK_CREATE_MESSAGE", {}),
        ]
        stays = [
            ("mcp__gmail__search_emails", {"to": "a@example.com"}),
            ("mcp__gmail__create_draft", {"to": "a@example.com"}),
            ("mcp__gmail__list_send_as", {}),
            ("mcp__gmail__create_email_label", {}),
            ("mcp__social__list_posts", {}),
            ("mcp__calendar__create_event", {"title": "Focus", "attendees": []}),
            ("mcp__send_tools__save_note", {"text": "Send it"}),
            ("connectors__notion__NOTION_CREATE_PAGE", {}),
        ]
        for tool, args in sent:
            self.assertTrue(sends.is_send(tool, args), tool)
        for tool, args in stays:
            self.assertFalse(sends.is_send(tool, args), tool)

    def test_the_commands_of_hermes_skills_are_held_and_other_commands_are_not(self):
        sent = [
            "cat << 'EOF' | himalaya template send\nTo: a@example.com\n\nHi\nEOF",
            '$GAPI gmail send --to a@example.com --subject "Hi" --body "Hello"',
            '$GAPI calendar create --summary "Review" --attendees "a@example.com"',
            'xurl post "Hello world"',
            'imsg send --to "+15550100" --text "Hi"',
            'python "$SCRIPT" twilio-send-sms "+15550100" "Done"',
        ]
        stays = [
            "himalaya template reply 42",
            "himalaya envelope list",
            '$GAPI gmail search "is:unread"',
            '$GAPI calendar create --summary "Focus"',
            "xurl read 42",
            "git commit -m 'send the reply'",
        ]
        for command in sent:
            self.assertTrue(sends.is_send("terminal", {"command": command}), command)
        for command in stays:
            self.assertFalse(sends.is_send("terminal", {"command": command}), command)

    def test_the_server_hears_every_kind_of_send_a_command_holds_and_who_stands_behind_it(self):
        self.hold(True)
        server = Server({"release": True})
        run = {"kind": "routine", "id": "r1"}
        both = {"command": 'imsg send --to "+15550100" --text "Hi" && xurl dm @ada "Hi"'}
        self.assertIsNone(
            sends.check(self.root, "iris", "terminal", both, server, session="s1", turn="t1", run=run)
        )
        self.assertEqual(server.calls[0][2]["kinds"], ["xurl-dm", "imsg"])
        self.assertEqual(server.behind, {"session": "s1", "turn": "t1", "run": run})
        sends.check(self.root, "iris", "a2a_call", CALL, server)
        self.assertNotIn("kinds", server.calls[1][2])

    def test_a_policy_file_that_cannot_be_read_holds(self):
        self.hold(True)
        (self.root / "novogent" / sends.HOLD_FILE).write_text("{", encoding="utf-8")
        self.assertTrue(sends.holds(self.root))

    def test_the_fingerprint_names_the_exact_call(self):
        same = sends.digest("a2a_call", {"message": "Hi", "agent": "x"})
        self.assertEqual(same, sends.digest("a2a_call", {"agent": "x", "message": "Hi"}))
        self.assertNotEqual(same, sends.digest("a2a_call", {"agent": "x", "message": "Hi!"}))
        self.assertNotEqual(same, sends.digest("a2a_orchestrate", {"agent": "x", "message": "Hi"}))


if __name__ == "__main__":
    unittest.main()
