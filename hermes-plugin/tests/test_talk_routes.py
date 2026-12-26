"""What a Bot asked its teammates, read from a real session store."""

import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "talk_routes.py"


def call(call_id: str, name: str, **args) -> dict:
    return {"id": call_id, "type": "function", "function": {"name": name, "arguments": json.dumps(args)}}


class TalkRoutesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_talk", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def write(self, session: str, *messages):
        from persistence.conversation.messages import NewMessage
        from persistence.conversation.sessions import NewSession
        from persistence_assembly import open_persistence, profile_scope

        store = open_persistence(profile_scope(home=self.home))
        try:
            store.sessions.create(NewSession(session_id=session, source="kanban", model="big"))
            for at, fields in enumerate(messages, start=1):
                store.messages.append(session, NewMessage(timestamp=float(at), **fields))
        finally:
            store.close()

    def ask(self, *sessions) -> dict:
        body = {"profile": "default", "sessions": [{"id": each} for each in sessions]}
        asked = self.client.post("/talk/asked", json=body).json()["asked"]
        return {each["call"]: (each["to"], each["message"], each["state"], each["reply"]) for each in asked}

    def test_a_question_comes_with_how_it_ended_and_other_tools_are_left_out(self):
        self.write(
            "run1",
            {"role": "user", "content": "work kanban task t_1"},
            {
                "role": "assistant",
                "content": "",
                "tool_calls": (
                    call("c1", "ask_teammate", teammate="bora", message="Is the room free?"),
                    call("c2", "terminal", command="ls"),
                ),
            },
            {"role": "tool", "content": json.dumps({"ok": True, "result": {"teammate": "bora", "reply": "Yes."}}),
             "tool_call_id": "c1", "tool_name": "ask_teammate"},
            {"role": "tool", "content": "a.txt", "tool_call_id": "c2", "tool_name": "terminal"},
            {
                "role": "assistant",
                "content": "",
                "tool_calls": (
                    call("c3", "tool_call",
                         calls=[{"name": "ask_teammate", "arguments": {"teammate": "cem", "message": "And you?"}}]),
                    call("c4", "ask_teammate", teammate="bora", message="Still there?"),
                ),
            },
            {"role": "tool", "content": json.dumps({"ok": False, "error": "on hold"}), "tool_call_id": "c3",
             "tool_name": "tool_call"},
        )
        self.assertEqual(
            self.ask("run1", "deleted"),
            {
                "c1": ("bora", "Is the room free?", "answered", "Yes."),
                "c3": ("cem", "And you?", "failed", "on hold"),
                "c4": ("bora", "Still there?", "open", None),
            },
        )

    def test_a_reply_that_wakes_the_chat_later_is_found_by_its_delivery(self):
        reply = json.dumps({"outcome": "@bora answered.", "reply": "Two left.", "status": "settled", "delivery_id": "d1"})
        sent = lambda delivery: json.dumps({"status": "queued", "delivery_id": delivery, "to": "bora"})
        self.write(
            "chat1",
            {
                "role": "assistant",
                "content": "",
                "tool_calls": (
                    call("m1", "message_agent", target="bora", message="How many?"),
                    call("m2", "message_agent", target="cem", message="Anyone?"),
                ),
            },
            {"role": "tool", "content": sent("d1"), "tool_call_id": "m1", "tool_name": "message_agent"},
            {"role": "tool", "content": sent("d2"), "tool_call_id": "m2", "tool_name": "message_agent"},
            {"role": "user", "content": f"[IMPORTANT: Background process p1 completed (exit code 0).\nCommand: x\nOutput:\n{reply}]"},
        )
        self.assertEqual(
            self.ask("chat1"),
            {"m1": ("bora", "How many?", "answered", "Two left."), "m2": ("cem", "Anyone?", "waiting", None)},
        )


if __name__ == "__main__":
    unittest.main()
