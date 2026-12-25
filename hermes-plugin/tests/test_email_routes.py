"""The name a mail server signs its checks with, found only where the mailbox proves it."""

import importlib.util
import os
import tempfile
import unittest
from email import message_from_string
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "email_routes.py"
ACCOUNT = {
    "EMAIL_ADDRESS": "bot@office.test",
    "EMAIL_PASSWORD": "made-up",
    "EMAIL_SMTP_HOST": "smtp.gmail.com",
}


def mail(sender: str, name: str | None = "mx.office.test"):
    results = f"Authentication-Results: {name}; spf=pass smtp.mailfrom={sender}\n" if name else ""
    return message_from_string(
        f"Received: from out.example.test by mx.office.test with ESMTPS; Fri, 1 Oct 2026\n{results}From: <{sender}>\n\n"
    )


class EmailRoutesTest(unittest.TestCase):
    def setUp(self):
        home = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": home, **ACCOUNT}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_email", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def ask(self, search: str) -> dict:
        return self.client.post("/email/receiver", json={"profile": "default", "search": search}).json()

    def test_gmail_is_known_and_a_saved_name_is_kept(self):
        with mock.patch.dict(os.environ, {"EMAIL_IMAP_HOST": "imap.gmail.com"}):
            self.assertEqual(self.ask("none"), {"state": "missing", "name": None})
            self.assertEqual(self.ask("missing"), {"state": "found", "name": "mx.google.com"})
            with mock.patch.dict(os.environ, {"EMAIL_AUTHSERV_ID": "mx.google.com"}):
                self.assertEqual(self.ask("missing"), {"state": "set", "name": None})

    def test_another_server_is_named_by_mail_that_agrees(self):
        mails = [mail("a@one.test"), mail("b@one.test"), mail("c@two.test"), mail("me@office.test", None)]
        self.assertEqual(self.routes.receiver_of(mails, "office.test"), "mx.office.test")

    def test_a_name_the_sender_could_have_written_is_not_taken(self):
        agreed = [mail("a@one.test"), mail("b@one.test"), mail("c@two.test")]
        for other in (mail("d@three.test", None), mail("d@three.test", "mx.elsewhere.test")):
            self.assertIsNone(self.routes.receiver_of([*agreed, other], "office.test"))
        self.assertIsNone(self.routes.receiver_of(agreed[:2], "office.test"))

    def test_the_mailbox_is_only_read(self):
        imap = mock.Mock(sock=mock.Mock(), capabilities=())
        imap.select.return_value = ("OK", [b"40"])
        imap.fetch.return_value = ("OK", [(b"40 (BODY", b"From: a@one.test\r\n\r\n"), b")"])
        adapter = SimpleNamespace(_connect_imap=lambda: imap, _address="a", _password="b")
        self.assertEqual(len(self.routes._newest(adapter)), 1)
        imap.select.assert_called_once_with("INBOX", readonly=True)
        rows, headers = imap.fetch.call_args.args
        self.assertEqual(rows, "11:40")
        self.assertIn("BODY.PEEK", headers)


if __name__ == "__main__":
    unittest.main()
