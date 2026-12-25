"""What the plugin reads out of Hermes's run ledger: a result's routine, and when each run was due."""

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "routine_routes.py"


class RoutineRoutesTest(unittest.TestCase):
    def client(self):
        home = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": home}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_routines", ROUTES)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        app = FastAPI()
        app.include_router(module.router)
        return TestClient(app)

    def test_missed_times_say_when_the_first_was_due_and_a_run_by_hand_has_no_time(self):
        client = self.client()
        from cron import executions

        executions.create_execution("job1", source="direct")
        executions.record_missed_occurrences(
            "job1", count=3, first_instant="2026-11-27T09:00:00+00:00", detail="while down",
        )
        answer = client.post("/routines/due", json={"profile": "default", "routine": "job1"}).json()
        self.assertEqual([run["status"] for run in answer["runs"]], ["missed"])
        self.assertTrue(answer["runs"][0]["due"].startswith("2026-11-27T09:00:00"))
        other = client.post("/routines/due", json={"profile": "default", "routine": "job2"}).json()
        self.assertEqual(other, {"runs": []})

    def test_a_look_counts_as_one_that_woke_the_bot_only_with_a_session(self):
        client = self.client()
        from cron import executions
        from persistence.conversation.sessions import NewSession
        from persistence_assembly import open_persistence, profile_scope

        job, run = "0123456789ab", "cron_0123456789ab_20261225_080000"
        for _ in range(3):
            executions.create_execution(job, source="direct")
        executions.record_missed_occurrences(job, count=2, first_instant=None, detail="while down")
        store = open_persistence(profile_scope(home=Path(os.environ["HERMES_HOME"])))
        try:
            store.sessions.create(NewSession(session_id=run, source="cron", model="big"))
        finally:
            store.close()
        body = {
            "profile": "default", "routines": [job, "job2"], "since": 0, "newest": 3,
            "sessions": [run, "chat1"],
        }
        answer = client.post("/routines/followed", json=body).json()
        self.assertEqual(answer["made"], {run: job})
        counts = [(each["id"], each["looked"], each["woke"], len(each["runs"])) for each in answer["routines"]]
        self.assertEqual(counts, [(job, 3, 1, 1), ("job2", 0, 0, 0)])

    def test_a_result_names_the_routine_hermes_delivered_it_for(self):
        client = self.client()

        from bots import live_delivery
        from cron import executions, scheduler_delivery

        run = executions.create_execution("job1", source="builtin")
        keys = []

        def deliver(_home, _owner, message, *, delivery_id, **_more):
            keys.append(delivery_id)
            return {"message": message, "status": "settled"}

        with mock.patch.object(live_delivery, "find_canonical_live_owner", return_value={"pid": 1}), \
                mock.patch.object(live_delivery, "deliver_to_live_owner", side_effect=deliver):
            job = {"id": "job1", "name": "Stock", "execution_id": run["id"]}
            self.assertIsNone(scheduler_delivery._deliver_to_bot_chat(job, "3 left", ""))

        ask = lambda key: client.post("/routines/result-of", json={"profile": "default", "key": key})
        self.assertEqual(ask(keys[0]).json(), {"routine": "job1"})
        self.assertEqual(ask("0" * 64).json(), {"routine": None})
        self.assertEqual(ask("not-a-key").status_code, 422)

    def test_a_result_is_posted_to_its_group_by_run_and_a_missing_group_says_so(self):
        client = self.client()
        from cron import scheduler_delivery_room

        post = lambda room: client.post("/routines/post", json={
            "room": room, "routine": "job1", "run": "run1", "name": "Numbers", "text": "@bora 3 left",
        }).json()
        with mock.patch.object(scheduler_delivery_room, "deliver_to_room", return_value=None) as deliver:
            self.assertEqual(post("g-one"), {"error": None})
        job = {"id": "job1", "name": "Numbers", "execution_id": "run1"}
        deliver.assert_called_once_with(job, "@bora 3 left", "g-one")
        # The server knows a group that is gone by these words.
        self.assertIn("no live Group Chat", post("g-gone")["error"])


if __name__ == "__main__":
    unittest.main()
