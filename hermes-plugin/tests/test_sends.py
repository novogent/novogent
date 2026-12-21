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

    def __call__(self, root, tool, profile, args, *, session):
        self.calls.append((tool, profile, args))
        return self.answer


class CheckTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())

    def hold(self, on):
        (self.root / "novogent").mkdir(exist_ok=True)
        (self.root / "novogent" / sends.HOLD_FILE).write_text(
            json.dumps({"hold": on}), encoding="utf-8"
        )

    def test_without_the_policy_a_send_goes_out_and_the_server_is_not_asked(self):
        server = Server({"held": True, "message": "Held."})
        self.assertIsNone(sends.check(self.root, "iris", "a2a_call", CALL, server))
        self.hold(False)
        self.assertIsNone(sends.check(self.root, "iris", "a2a_call", CALL, server))
        self.assertEqual(server.calls, [])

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

        def server(root, tool, profile, args, *, session):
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

    def test_the_fingerprint_names_the_exact_call(self):
        same = sends.digest("a2a_call", {"message": "Hi", "agent": "x"})
        self.assertEqual(same, sends.digest("a2a_call", {"agent": "x", "message": "Hi"}))
        self.assertNotEqual(same, sends.digest("a2a_call", {"agent": "x", "message": "Hi!"}))
        self.assertNotEqual(same, sends.digest("a2a_orchestrate", {"agent": "x", "message": "Hi"}))


if __name__ == "__main__":
    unittest.main()
