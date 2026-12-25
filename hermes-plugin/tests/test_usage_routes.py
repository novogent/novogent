"""What each session of a Bot used, named by the work it was for, read from a real session store."""

import importlib.util
import os
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "usage_routes.py"
RUN = "cron_0123456789ab_20261201_090000"


class UsageRoutesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_usage", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def ask(self, **fields):
        return self.client.post("/usage/work", json={"profile": "default", "since": 0, **fields})

    def test_a_run_and_its_helper_are_listed_under_the_routine(self):
        from persistence.conversation.sessions import NewSession, SessionLineageKind
        from persistence.conversation.usage import BillingRoute, TokenCounts, UsageDelta
        from persistence_assembly import open_persistence, profile_scope

        store = open_persistence(profile_scope(home=self.home))
        try:
            store.sessions.create(NewSession(session_id=RUN, source="cron", model="big"))
            store.sessions.create(
                NewSession(
                    session_id="helper1",
                    source="subagent",
                    model="big",
                    parent_session_id=RUN,
                    lineage_kind=SessionLineageKind.DELEGATE,
                )
            )
            for session, cost in ((RUN, 0.25), ("helper1", 0.5)):
                store.usage.queue_usage(
                    session,
                    UsageDelta(
                        tokens=TokenCounts(input_tokens=10, output_tokens=4),
                        api_call_count=1,
                        estimated_cost_usd=cost,
                        cost_status="estimated",
                        route=BillingRoute(model="big", billing_provider="openrouter"),
                    ),
                )
            store.usage.flush_usage()
        finally:
            store.close()

        answer = self.ask().json()
        self.assertFalse(answer["more"])
        rows = {row["id"]: row for row in answer["sessions"]}
        self.assertEqual(set(rows), {RUN, "helper1"})
        for row in rows.values():
            self.assertEqual((row["root"], row["routine"]), (RUN, "0123456789ab"))
        self.assertEqual((rows[RUN]["helper"], rows["helper1"]["helper"]), (False, True))
        self.assertEqual(sum(row["used"][0]["estimated"] for row in rows.values()), 0.75)

        self.assertTrue(self.ask(limit=1).json()["more"])
        self.assertEqual(self.ask(since=time.time() + 60).json(), {"sessions": [], "more": False})

    def test_replies_are_timed_from_each_message_to_the_end_of_its_answer(self):
        from persistence.conversation.messages import NewMessage
        from persistence.conversation.sessions import NewSession
        from persistence_assembly import open_persistence, profile_scope

        store = open_persistence(profile_scope(home=self.home))
        try:
            store.sessions.create(NewSession(session_id="chat1", source="tui", model="big"))
            for at, role in ((10, "user"), (12, "assistant"), (100, "user"), (101, "assistant"), (130, "assistant"),
                             (200, "user")):
                store.messages.append("chat1", NewMessage(role=role, content="Hello", timestamp=float(at)))
        finally:
            store.close()
        body = {"profile": "default", "sessions": ["chat1", "deleted"], "since": 50}
        self.assertEqual(
            self.client.post("/usage/times", json=body).json(),
            {"times": [{"session": "chat1", "spans": [[100, 130]]}]},
        )

    def test_a_card_is_read_from_the_dispatchers_request_and_nothing_else(self):
        card = lambda request: self.routes._card(SimpleNamespace(request_id=request))
        self.assertEqual(card('kanban:["default","t_0a1b2c3d",4]'), "t_0a1b2c3d")
        self.assertIsNone(card("kanban:broken"))
        self.assertIsNone(card("person:1"))
        self.assertIsNone(self.routes._card(None))


if __name__ == "__main__":
    unittest.main()
