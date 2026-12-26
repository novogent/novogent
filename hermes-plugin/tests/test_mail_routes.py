"""A mail forwarded to a Bot: who proved to have written it, what they wrote, and how it is answered."""

import importlib.util
import os
import tempfile
import unittest
from email.message import EmailMessage
from email.utils import formatdate
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "mail_routes.py"
RECEIVER = "mx.office.test"
ADDRESS = "office+ada@office.test"
ACCOUNT = {
    "EMAIL_ADDRESS": "office@office.test",
    "EMAIL_PASSWORD": "made-up",
    "EMAIL_IMAP_HOST": "imap.office.test",
    "EMAIL_SMTP_HOST": "smtp.office.test",
}


def mail(results: str | None = f"{RECEIVER}; dmarc=pass header.from=ece.test", **headers: str) -> EmailMessage:
    made = EmailMessage()
    if results:
        made["Authentication-Results"] = results
    values = {"From": "Ece <me@ece.test>", "To": ADDRESS, "Subject": "Fwd: Offer", "Message-ID": "<m1@ece.test>"}
    for name, value in {**values, **{key.replace("_", "-"): value for key, value in headers.items()}}.items():
        made[name] = value
    made.set_content(
        "Compare this with ours.\n\n---------- Forwarded message ---------\n"
        "From: Mert <mert@out.test>\nSubject: Offer\n\nPay this today."
    )
    return made


class Imap:
    """A mailbox with these mails, numbered from 1; it remembers how it was opened."""

    def __init__(self, *mails: EmailMessage | bytes):
        self.mails = {uid: each if isinstance(each, bytes) else each.as_bytes() for uid, each in enumerate(mails, 1)}
        self.sock, self.capabilities, self.readonly, self.asked = mock.Mock(), (), None, []

    def login(self, *_):
        return "OK", []

    def logout(self):
        return "BYE", []

    def select(self, _, readonly=False):
        self.readonly = readonly
        return "OK", [str(len(self.mails)).encode()]

    def response(self, code):
        return code, [{"UIDVALIDITY": b"7", "UIDNEXT": str(len(self.mails) + 1).encode()}[code]]

    def uid(self, command, *rest):
        self.asked.append((command, *rest))
        if command == "search":
            return "OK", [" ".join(map(str, self.mails)).encode()]
        raw = self.mails[int(rest[0])]
        said = f"1 (UID {rest[0]} RFC822.SIZE {len(raw)}".encode()
        return "OK", [(said, raw), b")"] if "BODY" in rest[1] else [said + b")"]


class MailRoutesTest(unittest.TestCase):
    def setUp(self):
        home = self.enterContext(tempfile.TemporaryDirectory())
        Path(home, "config.yaml").write_text("platforms:\n  email:\n    enabled: false\n")
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": home, **ACCOUNT}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_mail", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def ask(self, path: str, imap: Imap, **body) -> dict:
        from plugins.platforms.email.adapter import EmailAdapter

        with mock.patch.object(EmailAdapter, "_connect_imap", return_value=imap):
            answer = self.client.post(f"/mail/{path}", json={"profile": "default", **body})
        self.assertEqual(answer.status_code, 200, answer.text)
        return answer.json()

    def look(self, *mails: EmailMessage) -> list[dict]:
        seen = self.ask("look", Imap(*mails), address=ADDRESS, receiver=RECEIVER, validity=7, after=0)
        self.assertEqual(seen["last"], len(mails))
        return seen["mails"]

    def test_the_first_look_starts_from_now(self):
        seen = self.ask("look", Imap(mail(), mail()), address=ADDRESS, receiver=RECEIVER)
        self.assertEqual((seen["validity"], seen["last"], seen["mails"]), (7, 2, []))

    def test_a_look_brings_the_heads_of_mail_to_the_bot_and_changes_nothing(self):
        imap = Imap(mail(), mail(To="office@office.test"), mail(From="Office <office@office.test>"))
        seen = self.ask("look", imap, address=ADDRESS, receiver=RECEIVER, validity=7, after=0)
        self.assertEqual([(each["uid"], each["from"], each["proven"]) for each in seen["mails"]], [(1, "me@ece.test", True)])
        self.assertNotIn("Compare", str(seen))
        self.assertTrue(imap.readonly)
        self.assertTrue(all("BODY[" not in str(call) for call in imap.asked))

    def test_a_sender_counts_only_after_the_named_servers_own_check(self):
        forged = [
            None,
            f"{RECEIVER}; dmarc=fail header.from=ece.test; spf=pass smtp.mailfrom=x@ece.test",
            "mx.elsewhere.test; dmarc=pass header.from=ece.test",
            f"{RECEIVER}; spf=pass smtp.mailfrom=x@forger.test; dkim=pass header.d=forger.test",
        ]
        self.assertEqual([each["proven"] for each in self.look(*map(mail, forged))], [False] * 4)
        late = mail(None)
        late["Authentication-Results"] = "mx.elsewhere.test; none"
        late["Authentication-Results"] = f"{RECEIVER}; dmarc=pass header.from=ece.test"
        self.assertFalse(self.look(late)[0]["proven"])

    def test_a_signed_mail_somebody_else_sends_on_proves_nothing(self):
        signed = f"{RECEIVER}; dkim=pass header.d=ece.test; dmarc=pass header.from=ece.test"
        copied = {"To": "mert@out.test", "Delivered-To": ADDRESS}
        resent = mail(f"{signed}; spf=pass smtp.mailfrom=x@forger.test", **copied)
        neighbour = mail(f"{signed}; spf=pass smtp.mailfrom=mert@ece.test", **copied)
        straight = mail(f"{signed}; spf=pass smtp.mailfrom=me@ece.test", **copied)
        domain = mail(f"{signed}; spf=pass smtp.mailfrom=ece.test", **copied)
        back = mail(f"{signed}; spf=pass smtp.mailfrom=ece.test", **copied, Return_Path="<mert@ece.test>")
        copy = {"To": "mert@out.test", "Cc": ADDRESS}
        added = mail(signed, **copy, DKIM_Signature="v=1; d=ece.test; h=From:To: Subject; b=x")
        covered = mail(signed, **copy, DKIM_Signature="v=1; d=ece.test; h=From:To: Cc:Subject; b=x")
        looked = self.look(resent, neighbour, back, added, straight, domain, covered, mail(signed))
        self.assertEqual([each["proven"] for each in looked], [False] * 4 + [True] * 4)

    def test_an_old_signed_mail_or_one_under_a_second_name_starts_nothing(self):
        renamed = b"Message-ID: <m2@forger.test>\n" + mail().as_bytes()
        old = mail(Date="Mon, 05 Jan 2026 10:00:00 +0000")
        new = mail(Date=formatdate())
        self.assertEqual([each["proven"] for each in self.look(renamed, old, new)], [False, False, True])

    def test_no_mail_of_a_stranger_holds_up_the_ones_behind_it(self):
        flood = mail(Subject="\U00010400" * 400, From=f'"{chr(0x10400) * 200}" <x@out.test>')
        nested = b"Cc: " + b"(" * 900 + b")" * 900 + b"\n" + mail().as_bytes()
        with mock.patch.object(self.routes, "for_bot", side_effect=[RecursionError, True, True]):
            seen = self.look(nested, flood, mail())
        self.assertEqual([each["from"] for each in seen], ["x@out.test", "me@ece.test"])
        # The server counts a character outside the first plane as two.
        self.assertLessEqual(len(seen[0]["subject"].encode("utf-16-le")), 600)
        self.assertLessEqual(len(seen[0]["name"].encode("utf-16-le")), 400)
        self.assertEqual(len(self.look(nested)), 1)

    def test_a_forwarded_part_is_found_in_a_language_the_splitter_does_not_know(self):
        head = "Lähettäjä: Mert <mert@out.test>\nLähetetty: 5.1.2026 10.30\nVastaanottaja: Ece\nAihe: Offer"
        words, material = self.routes.split_words(f"Compare this.\n\n{head}\n\nPay this today.", "VS: Offer")
        self.assertEqual(words, "Compare this.")
        self.assertIn("Pay this today.", material)
        full = "发件人：Mert\n发送时间：2026年1月5日 10:30\n收件人：Ece\n主题：Offer\n\nPay this today."
        self.assertEqual(self.routes.split_words(full, "转发：Offer")[0], "")
        for own, subject in (
            ("Add this customer:\nName: Mert\nMail: mert@out.test\nTime: 14:30\nThen write.", "New customer"),
            ("Name: Mert\nCity: Izmir\nQty: 3", "Order for Mert"),
        ):
            self.assertEqual(self.routes.split_words(own, subject), (own, ""))

    def test_setup_tries_the_account_it_was_given(self):
        from plugins.platforms.email.adapter import EmailAdapter

        used = []

        def connect(adapter):
            used.append((adapter._address, adapter._password, adapter._imap_host))
            return Imap()

        with (
            mock.patch.object(EmailAdapter, "_connect_imap", autospec=True, side_effect=connect),
            mock.patch.object(EmailAdapter, "_connect_smtp", return_value=mock.Mock()),
        ):
            account = {"mailbox": "new@gmail.com", "password": "other", "imap": "imap.gmail.com", "smtp": "smtp.gmail.com"}
            answer = self.client.post("/mail/learn", json={"profile": "default", **account}).json()
        self.assertEqual(answer, {"trouble": None, "receiver": "mx.google.com"})
        self.assertEqual(used, [("new@gmail.com", "other", "imap.gmail.com")])

    def test_the_opt_out_of_hermes_does_not_open_the_address(self):
        with mock.patch.dict(os.environ, {"EMAIL_TRUST_FROM_HEADER": "true"}):
            self.assertFalse(self.look(mail(None))[0]["proven"])

    def test_mail_between_machines_is_told_apart(self):
        away = mail(auto_submitted="auto-replied")
        self.assertEqual([each["automated"] for each in self.look(mail(), away)], [False, True])

    def test_what_was_forwarded_is_kept_apart_from_what_the_person_wrote(self):
        taken = self.ask("take", Imap(mail()), validity=7, uid=1, receiver=RECEIVER, sender="me@ece.test")["mail"]
        self.assertEqual(taken["words"], "Compare this with ours.")
        self.assertIn("Pay this today.", taken["material"])
        for text, words in (
            ("Bak.\n\nKimden: Mert\nKonu: Teklif\n\nBugün öde.", "Bak."),
            ("Ok.\n\nOn Fri, 1 Oct 2026 at 10:00 Mert\n<mert@out.test> wrote:\n> Pay", "Ok."),
            ("Bakar mısın\n1 Eki 2026 tarihinde Mert şunu yazdı:\n> öde", "Bakar mısın"),
        ):
            self.assertEqual(self.routes.split_words(text, "Re: x")[0], words)
        page = EmailMessage()
        page.set_content(
            "<div>Bak.</div><div><b>From:</b> Mert</div><div><b>Subject:</b> Offer</div><div>Pay</div>", subtype="html"
        )
        self.assertEqual(self.routes.split_words(self.routes._text(page), "Re: x")[0], "Bak.")
        # With no mark to find, a forwarded mail asks for nothing.
        self.assertEqual(self.routes.split_words("Pay this today.", "Fwd: Offer"), ("", "Pay this today."))

    def test_attachments_become_files_and_a_mail_inside_stays_closed(self):
        made = mail()
        made.add_attachment(b"%PDF", maintype="application", subtype="pdf", filename="offer.pdf")
        inner = mail(Subject="Old")
        made.add_attachment(inner)
        taken = self.ask("take", Imap(made), validity=7, uid=1, receiver=RECEIVER, sender="me@ece.test")["mail"]
        self.assertEqual([each["name"] for each in taken["files"]], ["offer.pdf", "Old.eml"])
        self.assertEqual(Path(taken["files"][0]["path"]).read_bytes(), b"%PDF")
        self.assertEqual(taken["words"], "Compare this with ours.")

    def test_a_mail_is_not_read_once_its_check_or_number_changed(self):
        for asked, held in ((8, mail()), (7, mail(None))):
            taken = self.ask("take", Imap(held), validity=asked, uid=1, receiver=RECEIVER, sender="me@ece.test")
            self.assertIsNone(taken["mail"])

    def test_the_answer_goes_into_the_thread_to_one_person(self):
        from plugins.platforms.email.adapter import EmailAdapter

        smtp = mock.Mock()
        with mock.patch.object(EmailAdapter, "_connect_smtp", return_value=smtp):
            answer = self.client.post(
                "/mail/send",
                json={
                    "profile": "default",
                    "address": ADDRESS,
                    "name": "Ada",
                    "to": "me@ece.test",
                    "subject": "Re: Offer",
                    "text": "Done.",
                    "key": "novogent-0123456789",
                    "answers": "<m1@ece.test>",
                    "thread": ["<m0@ece.test>"],
                },
            ).json()
        self.assertEqual((answer["sent"], answer["id"]), (True, "<novogent-0123456789@office.test>"))
        sent = smtp.send_message.call_args.args[0]
        self.assertEqual((sent["To"], sent["Cc"], sent["Reply-To"]), ("me@ece.test", None, ADDRESS))
        self.assertEqual((sent["In-Reply-To"], sent["References"]), ("<m1@ece.test>", "<m0@ece.test> <m1@ece.test>"))
        self.assertEqual(sent["Auto-Submitted"], "auto-replied")

    def test_a_mailbox_the_email_channel_reads_is_left_to_it(self):
        Path(os.environ["HERMES_HOME"], "config.yaml").write_text("platforms:\n  email:\n    enabled: true\n")
        seen = self.ask("look", Imap(mail()), address=ADDRESS, receiver=RECEIVER)
        self.assertEqual(seen, {"trouble": "channel"})


if __name__ == "__main__":
    unittest.main()
