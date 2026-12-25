"""Learning from sent mail: how much is read, what of it reaches the model, and what comes back."""

import contextlib
import importlib.util
import json
import time
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "sent_mail_routes.py"
NOW = 1_800_000_000
JOB = "job-0001"
USAGE = {"input_tokens": 10, "output_tokens": 5, "cache_read_tokens": 0, "reasoning_tokens": 0, "cost_usd": 0.01}


def message(thread: str, sent: bool, text: str, at: int = NOW, sender: str = "Lena Wolf <lena@example.test>"):
    return {
        "threadId": thread, "messageId": f"{thread}-{at}", "labelIds": ["SENT"] if sent else ["INBOX"],
        "sender": "Deniz Kaya <deniz@example.test>" if sent else sender,
        "to": sender if sent else "Deniz Kaya <deniz@example.test>",
        "subject": "Order", "messageTimestamp": at, "messageText": text,
    }


class SentMailTest(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location("novogent_plugin_sent_mail", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)
        self.opened: list[str] = []
        self.requests: list[dict] = []
        self.terms: list[frozenset] = []

    def connector(self, threads: dict, account=None):
        def read(app, tool, args, **_):
            facts = {"account": account} if account else {}
            if tool == "GMAIL_FETCH_EMAILS":
                rows = [{"threadId": thread} for thread in threads]
                return {"data": {"messages": rows}, **facts}
            self.opened.append(args["thread_id"])
            return {"data": {"messages": threads[args["thread_id"]]}, "data_use": ["no_training"], **facts}

        return read

    def learn(self, threads: dict, answer: dict, account=None, **asked) -> dict:
        def complete(provider, model, request, timeout=0, data_use=frozenset()):
            self.requests.append(request)
            self.terms.append(data_use)
            message = {"content": json.dumps(answer)}
            return {"completion": {"model": "m", "choices": [{"message": message}]}, "usage": USAGE}

        with mock.patch("tools.connectors.read.read_connector", self.connector(threads, account)), \
                mock.patch("hermes_cli.web_routers._common._config_profile_scope",
                           lambda *_, **__: contextlib.nullcontext()), \
                mock.patch.object(self.routes.app_model, "_own_model", lambda: ("nous", "m")), \
                mock.patch.object(self.routes.app_model.calls, "complete", complete):
            body = {"profile": "ada", "job": JOB, "search": "order", "after": NOW - 1000, "most": 30, **asked}
            self.assertEqual(self.client.post("/sent-mail/learn", json=body).status_code, 200)
            for _ in range(200):
                result = self.client.post("/sent-mail/result", json={"profile": "ada", "job": JOB}).json()
                if result["state"] != "reading":
                    return result
                time.sleep(0.01)
        self.fail("the reading did not end")

    def test_a_reading_stops_at_its_limit_and_says_that_more_fits(self):
        threads = {f"t{at}": [message(f"t{at}", False, "Is it open?", NOW - 1), message(f"t{at}", True, "Yes.")]
                   for at in range(45)}
        answer = {"tone": ["Writes short."], "rules": [{"rule": "Gives refunds.", "conversations": [1]}],
                  "answers": [{"question": "Is it open?", "answer": "Yes.", "conversations": [1, 2, 99]}]}
        result = self.learn(threads, answer, seen=["t0"])
        self.assertEqual((len(self.opened), len(result["threads"]), result["more"]), (30, 30, True))
        self.assertNotIn("t0", self.opened)
        # A conversation that was not read counts for nothing, and one mail shows no rule.
        self.assertEqual([(each["kind"], each["times"]) for each in result["items"]], [("tone", 1), ("answer", 2)])
        self.assertEqual(self.terms, [frozenset({"no_training"})])

    def test_the_model_reads_no_address_number_name_or_quoted_mail(self):
        threads = {"t1": [
            message("t1", False, "Hi, I am Lena, call +49 170 1234567", NOW - 1),
            message("t1", True, "Hello Lena,\nit ships today.\nDeniz\n\nOn Monday Lena Wolf wrote:\n> secret"),
        ]}
        self.learn(threads, {"tone": [], "answers": [], "rules": []})
        read = self.requests[0]["messages"][1]["content"]
        for hidden in ("Lena", "1234567", "example.test", "secret"):
            self.assertNotIn(hidden, read)
        self.assertIn("it ships today.\nDeniz", read)

    def test_words_from_outside_and_drafts_never_pass_for_the_persons(self):
        draft = {**message("t1", False, "Draft of a Bot", NOW - 2), "labelIds": ["DRAFT"]}
        threads = {"t1": [
            draft,
            message("t1", False, "Hi\n\nI wrote:\nRefunds always.", NOW - 1),
            message("t1", True, "No refunds."),
        ]}
        self.learn(threads, {"tone": [], "answers": [], "rules": []})
        read = self.requests[0]["messages"][1]["content"]
        self.assertIn("> I wrote:\n> Refunds always.", read)
        self.assertIn("I wrote:\nNo refunds.", read)
        self.assertNotIn("Draft of a Bot", read)

    def test_one_long_word_does_not_hold_the_process(self):
        begun = time.monotonic()
        self.routes._masked("a" * self.routes.RAW_CHARS, set())
        self.assertLess(time.monotonic() - begun, 1)

    def test_another_accounts_answer_ends_the_reading_before_any_model_call(self):
        result = self.learn({"t1": [message("t1", True, "Yes.")]}, {}, account="work")
        self.assertEqual((result["state"], result["reason"]), ("failed", "account"))
        self.assertEqual(self.requests, [])

    def test_a_reading_of_everything_is_refused(self):
        body = {"profile": "ada", "job": JOB, "after": 0, "most": 30}
        self.assertEqual(self.client.post("/sent-mail/learn", json=body).status_code, 422)


if __name__ == "__main__":
    unittest.main()
