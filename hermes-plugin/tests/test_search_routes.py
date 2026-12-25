"""The search for passages by writer and day, over a real session store."""

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "search_routes.py"


class SearchRoutesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_search", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def write(self, session: str, *messages, source: str = "tui"):
        """`messages` as (when, role, text, submission or None)."""
        from persistence.conversation.messages import NewMessage
        from persistence.conversation.sessions import NewSession
        from persistence_assembly import open_persistence, profile_scope

        store = open_persistence(profile_scope(home=self.home))
        try:
            store.sessions.create(NewSession(session_id=session, source=source, model="big"))
            for at, role, text, submission in messages:
                metadata = {"submission_id": submission} if submission else None
                store.messages.append(
                    session, NewMessage(role=role, content=text, timestamp=float(at), display_metadata=metadata)
                )
        finally:
            store.close()

    def ask(self, **fields) -> list[dict]:
        body = {"profile": "default", "query": "zebra", "sources": ["tui"], **fields}
        answer = self.client.post("/search/passages", json=body)
        self.assertEqual(answer.status_code, 200, answer.text)
        return answer.json()["passages"]

    def test_every_writer_of_a_chat_keeps_an_older_second_match(self):
        self.write(
            "chat1",
            (10, "user", "[Ada] the first zebra", "person:u1/a"),
            (20, "user", "[Bo] my zebra", "person:u2/b"),
            (30, "assistant", "a zebra is striped", None),
            (40, "user", "[Ada] " + "and then " * 80 + "that zebra", "person:u1/c"),
        )
        found = self.ask(role="user")
        self.assertEqual([each["at"] for each in found], [40, 20, 10])
        self.assertTrue(found[0]["start"].startswith("[Ada] "), "the label of a passage from deep in a message")
        self.assertEqual(found[1]["submissions"], ["person:u2/b"])
        self.assertIn(">>>zebra<<<", found[2]["snippet"])
        self.assertEqual([each["role"] for each in self.ask(role="assistant")], ["assistant"])

    def test_a_busy_writer_leaves_room_for_the_other(self):
        busy = [(at, "assistant", f"zebra number {at}", None) for at in range(20, 30)]
        self.write("chat1", (10, "user", "[Ada] one zebra", "person:u1/a"), *busy)
        self.assertEqual([each["at"] for each in self.ask()], [29, 28, 27, 10])

    def test_days_bound_the_message_and_not_the_chat_and_other_chats_stay_out(self):
        self.write("chat1", *((at, "user", f"[Ada] zebra {at}", None) for at in (10, 20, 30)))
        self.write("cron1", (20, "user", "zebra count", None), source="cron")
        self.assertEqual([each["at"] for each in self.ask(after=15, before=30)], [20])
        self.assertEqual(self.ask(after=31), [])
        self.assertEqual(self.ask(query="giraffe"), [])


if __name__ == "__main__":
    unittest.main()
