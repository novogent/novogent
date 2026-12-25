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

    def write(
        self, session: str, source: str, *messages, user: str = "1", name: str = "Deniz", chat: str = "dm", **more
    ):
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
                    **more,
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

    def test_a_copy_made_in_an_app_of_a_conversation_begun_in_novogent_is_never_served(self):
        from persistence.conversation.sessions import SessionLineageKind

        self.write("own1", "tui", (10, "user", "my zebra"))
        self.write("tg1", "telegram", (20, "user", "a zebra"))
        for copy, of in (("copy1", "own1"), ("copy2", "tg1")):
            self.write(
                copy,
                "telegram",
                (30, "user", "zebra again"),
                parent_session_id=of,
                lineage_kind=SessionLineageKind.BRANCH,
            )
        self.assertEqual({chat["id"] for chat in self.ask("chats")["chats"]}, {"tg1", "copy2"})
        self.assertIsNone(self.ask("chat", session="copy1")["chat"])
        self.assertEqual({each["chat"]["id"] for each in self.ask("words", query="zebra")["found"]}, {"tg1", "copy2"})

    def test_a_business_whatsapp_id_without_a_number_is_not_sure(self):
        self.write("wc1", "whatsapp_cloud", (10, "user", "hello"), user="4479")
        self.write("wc2", "whatsapp_cloud", (20, "user", "hello"), user="TR.ab12")
        self.assertTrue(self.ask("chat", session="wc1")["chat"]["sure"])
        self.assertFalse(self.ask("chat", session="wc2")["chat"]["sure"])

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
