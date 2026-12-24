"""Tracing a result in a Bot's chat back to its routine, with the id Hermes's own delivery gives it."""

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
    def test_a_result_names_the_routine_hermes_delivered_it_for(self):
        home = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": home}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_routines", ROUTES)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        app = FastAPI()
        app.include_router(module.router)
        client = TestClient(app)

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


if __name__ == "__main__":
    unittest.main()
