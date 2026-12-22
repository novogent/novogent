"""Ending what Hermes tells the chats that follow a card, on a board in a temporary folder."""

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "board_routes.py"


class BoardRoutesTest(unittest.TestCase):
    def setUp(self):
        home = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(mock.patch.dict(os.environ, {
            "HERMES_HOME": home, "HERMES_KANBAN_DB": str(Path(home) / "kanban.db"),
        }))
        spec = importlib.util.spec_from_file_location("novogent_plugin_board", ROUTES)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        app = FastAPI()
        app.include_router(module.router)
        self.client = TestClient(app)

    def test_every_chat_that_follows_the_card_is_dropped_and_no_other_cards(self):
        from hermes_cli import kanban_db
        from hermes_cli.kanban_db_connect import connect_closing
        from hermes_cli.kanban_db_notify import add_notify_sub, list_notify_subs

        with connect_closing() as conn:
            card, other = (kanban_db.create_task(conn, title=title) for title in ("One", "Two"))
            for task, chat in ((card, "a"), (card, "b"), (other, "a")):
                add_notify_sub(conn, task_id=task, platform="tui", chat_id=chat)
        self.assertEqual(self.client.post(f"/cards/{card}/unfollow").json(), {"ended": 2})
        with connect_closing() as conn:
            self.assertEqual(list_notify_subs(conn, card), [])
            self.assertEqual(len(list_notify_subs(conn, other)), 1)
        self.assertEqual(self.client.post("/cards/no%20card/unfollow").status_code, 400)


if __name__ == "__main__":
    unittest.main()
