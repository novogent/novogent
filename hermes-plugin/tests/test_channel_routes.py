"""The messaging conversations of a Bot, over a real session store."""

import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "channel_routes.py"
OWN = ["local", "tui", "cron"]


class ChannelRoutesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_channels", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def write(self, session: str, source: str, *messages, user: str = "1", name: str = "Deniz", chat: str = "dm"):
        """`messages` as (when, role, text)."""
        from persistence.conversation.messages import NewMessage
        from persistence.conversation.sessions import NewSession
        from persistence_assembly import open_persistence, profile_scope

        store = open_persistence(profile_scope(home=self.home))
        try:
            origin = {"platform": source, "chat_id": user, "user_name": name, "user_id": user}
            store.sessions.create(
                NewSession(
                    session_id=session,
                    source=source,
                    model="big",
                    user_id=user,
                    chat_id=user,
                    chat_type=chat,
                    origin=origin,
                )
            )
            for at, role, text in messages:
                store.messages.append(session, NewMessage(role=role, content=text, timestamp=float(at)))
        finally:
            store.close()

    def ask(self, path: str, **fields) -> dict:
        answer = self.client.post(f"/channels/{path}", json={"profile": "default", "own": OWN, **fields})
        self.assertEqual(answer.status_code, 200, answer.text)
        return answer.json()

    def test_only_what_an_app_brought_is_listed_with_its_latest_words(self):
        self.write("tg1", "telegram", (10, "user", "is it open"), (20, "assistant", "yes, until six"))
        self.write("own1", "tui", (30, "user", "my own words"))
        (chat,) = self.ask("chats")["chats"]
        self.assertEqual((chat["id"], chat["platform"], chat["user_name"]), ("tg1", "telegram", "Deniz"))
        self.assertEqual((chat["accounts"], chat["sure"]), (["1"], True))
        self.assertEqual([each["text"] for each in chat["recent"]], ["yes, until six", "is it open"])
        self.assertIsNone(self.ask("chat", session="own1")["chat"])
        self.assertIsNone(self.ask("chat", session="gone")["chat"])

    def test_a_search_finds_a_conversation_once_and_nothing_of_the_bots_other_chats(self):
        self.write("tg1", "telegram", (10, "user", "a zebra"), (20, "assistant", "which zebra"))
        self.write("own1", "tui", (30, "user", "my zebra"))
        (found,) = self.ask("words", query="zebra")["found"]
        self.assertEqual((found["chat"]["id"], found["role"], found["at"]), ("tg1", "assistant", 20))

    def test_a_whatsapp_address_is_sure_only_with_the_number_its_bridge_names(self):
        self.write("wa1", "whatsapp", (10, "user", "hello"), user="155@lid")
        self.assertFalse(self.ask("chat", session="wa1")["chat"]["sure"])
        bridge = self.home / "platforms" / "whatsapp" / "session"
        bridge.mkdir(parents=True)
        (bridge / "lid-mapping-155_reverse.json").write_text(json.dumps("4479"))
        chat = self.ask("chat", session="wa1")["chat"]
        self.assertTrue(chat["sure"])
        self.assertIn("4479", chat["accounts"])
        self.assertEqual(chat["number"], "4479")


if __name__ == "__main__":
    unittest.main()
