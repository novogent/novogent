"""Which helper a report names, read from a real delegation ledger."""

import importlib.util
import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "helpers_routes.py"


class HelpersRoutesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_helpers", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def test_a_report_leads_to_its_helper_by_batch_and_place(self):
        from persistence.authority.coordination import OwnerStamp
        from persistence_assembly import open_persistence, profile_scope

        results = [
            {"task_index": 0, "status": "completed", "subagent_id": "sa-0-aa"},
            {"task_index": 1, "status": "failed", "subagent_id": "sa-1-bb"},
        ]
        store = open_persistence(profile_scope(home=self.home))
        try:
            store.coordination.record_delegation_dispatch(
                delegation_id="deleg_1", origin_session="", origin_ui_session_id="", parent_session_id=None,
                dispatched_at=time.time(), owner=OwnerStamp(pid=os.getpid(), started_at=None), task={"goals": ["a", "b"]},
            )
            store.coordination.record_delegation_completion(
                delegation_id="deleg_1", state="completed", completed_at=time.time(),
                event={"delegation_id": "deleg_1"}, result={"results": results},
            )
        finally:
            store.close()

        ask = lambda batch, index: self.client.post(
            "/helpers/reported", json={"profile": "default", "batch": batch, "index": index}
        ).json()
        self.assertEqual(ask("deleg_1", 1), {"helper": "sa-1-bb"})
        self.assertEqual(ask("deleg_1", 2), {"helper": None})
        self.assertEqual(ask("deleg_gone", 0), {"helper": None})


if __name__ == "__main__":
    unittest.main()
