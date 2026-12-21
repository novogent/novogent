"""The memory provider: what it forwards to the server, on which route and with which body, through
Hermes's own MemoryManager where it is the caller, and what a server that does not answer costs."""

import importlib.util
import io
import json
import os
import tempfile
import unittest
import urllib.error
import urllib.parse
from pathlib import Path
from unittest import mock

from agent.memory_manager import MemoryManager
from hermes_constants import reset_hermes_home_override, set_hermes_home_override

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_memory():
    spec = importlib.util.spec_from_file_location("novogent_memory_provider", PLUGIN_DIR / "memory" / "__init__.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


memory = load_memory()
TOKEN = "A" * 43
BOT_TOOLS = ["memory_search", "memory_save", "memory_update", "memory_forget", "memory_ask"]
KEEPER_TOOLS = ["memory_sessions", "memory_read_session", "memory_consolidate"]


class Server:
    """Stands in for the HTTP call to the server: keeps each request and answers by route."""

    def __init__(self, answers=None):
        self.answers = answers or {}
        self.calls = []

    def __call__(self, request, timeout):
        path = urllib.parse.urlsplit(request.full_url).path
        self.calls.append(
            {"path": path, "body": json.loads(request.data), "timeout": timeout, "auth": request.get_header("Authorization")}
        )
        return io.BytesIO(json.dumps(self.answers.get(path, {"ok": True})).encode())

    def to(self, path):
        return [call for call in self.calls if call["path"] == path]


def unreachable(request, timeout):
    raise urllib.error.URLError("connection refused")


class MemoryTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        (self.root / "novogent").mkdir()
        (self.root / "novogent" / "server.json").write_text(
            json.dumps({"url": "http://127.0.0.1:5731", "token": TOKEN})
        )
        self.home = self.root / "profiles" / "ada"
        self.home.mkdir(parents=True)

    def provider(self, opener, *, profile="ada", context="primary", title="Bot Chat"):
        provider = memory.NovogentMemoryProvider(opener=opener)
        provider.initialize(
            "s1",
            hermes_home=str(self.root / "profiles" / profile),
            platform="novogent",
            agent_identity=profile,
            agent_context=context,
            session_title=title,
        )
        self.addCleanup(provider.shutdown)
        return provider

    def memory_bot(self, profile):
        (self.root / "novogent" / "memory.json").write_text(json.dumps({"memory_bot": profile}))

    def test_hermes_loads_the_provider_linked_into_a_profile(self):
        # As the server links it: plugins/novogent-memory -> hermes-plugin/memory, loaded by Hermes under
        # its synthetic namespace, where channel.py is found by path.
        (self.root / "plugins").mkdir()
        os.symlink(PLUGIN_DIR / "memory", self.root / "plugins" / "novogent-memory")
        with mock.patch.dict(os.environ, {"HERMES_HOME": str(self.root)}):
            from plugins.memory import load_memory_provider

            provider = load_memory_provider("novogent-memory")
        self.assertEqual(type(provider).__name__, "NovogentMemoryProvider")
        self.assertEqual(provider.name, "novogent-memory")

    def test_it_is_available_once_the_server_wrote_its_channel(self):
        with mock.patch.dict(os.environ, {"HERMES_HOME": str(self.root)}):
            self.assertTrue(memory.NovogentMemoryProvider().is_available())
            (self.root / "novogent" / "server.json").unlink()
            self.assertFalse(memory.NovogentMemoryProvider().is_available())

    def test_the_cards_come_at_start_with_the_profile_session_and_title(self):
        server = Server({"/plugin/memory/cards": {"ok": True, "context": "## What you know\n- Ayla runs sales."}})
        provider = self.provider(server)
        self.assertEqual(provider.system_prompt_block(), "## What you know\n- Ayla runs sales.")
        call = server.to("/plugin/memory/cards")[0]
        self.assertEqual(
            call["body"],
            {"profile": "ada", "args": {"session_title": "Bot Chat", "platform": "novogent"}, "session": "s1"},
        )
        self.assertEqual(call["timeout"], memory.CARDS_TIMEOUT_S)
        self.assertEqual(call["auth"], f"Bearer {TOKEN}")

    def test_no_cards_from_a_server_that_does_not_answer(self):
        self.assertEqual(self.provider(unreachable).system_prompt_block(), "")

    def test_recall_carries_the_author_hermes_named_for_this_turn(self):
        server = Server({"/plugin/memory/recall": {"ok": True, "context": "Ayla prefers mornings."}})
        provider = self.provider(server)
        provider.on_turn_start(1, "When can we meet?", author_id="person:u1", author_name="Ayla", author_is_bot=False)
        self.assertEqual(provider.prefetch("When can we meet?", session_id="s1"), "Ayla prefers mornings.")
        call = server.to("/plugin/memory/recall")[0]
        self.assertEqual(
            call["body"]["args"],
            {
                "query": "When can we meet?",
                "session_title": "Bot Chat",
                "author": {"id": "person:u1", "name": "Ayla", "is_bot": False},
            },
        )
        self.assertEqual(call["timeout"], memory.RECALL_TIMEOUT_S)
        # Hermes reports a turn without an author as None, None, False: the last author does not carry over.
        provider.on_turn_start(2, "And next week?", author_id=None, author_name=None, author_is_bot=False)
        provider.prefetch("And next week?", session_id="s1")
        self.assertIsNone(server.to("/plugin/memory/recall")[1]["body"]["args"]["author"])

    def test_recall_is_empty_when_the_server_does_not_answer(self):
        provider = self.provider(unreachable)
        provider.on_turn_start(1, "hello there", author_id="person:u1", author_name="Ayla", author_is_bot=False)
        self.assertEqual(provider.prefetch("hello there"), "")

    def test_a_finished_turn_goes_to_the_server_off_the_turn_with_its_author(self):
        server = Server()
        provider = self.provider(server)
        provider.sync_turn(
            "Book the room.",
            "Booked for 10:00.",
            session_id="s1",
            turn_author={"id": "bot:bora", "name": "Bora", "is_bot": True},
        )
        provider.sync_turn("Thanks.", "You're welcome.", session_id="s1")
        provider.shutdown()
        turns = server.to("/plugin/memory/turn")
        self.assertEqual(
            turns[0]["body"],
            {
                "profile": "ada",
                "args": {
                    "session_title": "Bot Chat",
                    "platform": "novogent",
                    "author": {"id": "bot:bora", "name": "Bora", "is_bot": True},
                    "user": "Book the room.",
                    "assistant": "Booked for 10:00.",
                },
                "session": "s1",
            },
        )
        self.assertIsNone(turns[1]["body"]["args"]["author"])

    def test_no_turn_from_a_routine_a_fork_or_the_memory_bot(self):
        server = Server()
        for provider in (self.provider(server, context="cron"), self.provider(server, context="subagent")):
            provider.sync_turn("Run the report.", "Done.", session_id="s1")
            provider.shutdown()
        self.memory_bot("memory-keeper")
        keeper = self.provider(server, profile="memory-keeper")
        keeper.sync_turn("Review the day.", "Saved three facts.", session_id="s1")
        keeper.shutdown()
        self.assertEqual(server.to("/plugin/memory/turn"), [])
        # A fork never shows the cards, so it does not ask for them.
        self.assertEqual(len(server.to("/plugin/memory/cards")), 2)

    def test_a_built_in_memory_write_is_mirrored_with_the_entry_it_replaced(self):
        server = Server()
        provider = self.provider(server)
        provider.on_memory_write(
            "replace", "user", "Ayla prefers mornings.", metadata={"previous_content": "Ayla prefers evenings."}
        )
        provider.on_memory_write("add", "memory", "The office is in Kadikoy.")
        provider.shutdown()
        mirrors = server.to("/plugin/memory/mirror")
        self.assertEqual(
            mirrors[0]["body"]["args"],
            {
                "action": "replace",
                "target": "user",
                "content": "Ayla prefers mornings.",
                "previous": "Ayla prefers evenings.",
            },
        )
        self.assertIsNone(mirrors[1]["body"]["args"]["previous"])

    def test_a_switched_session_is_the_one_later_calls_name(self):
        server = Server()
        provider = self.provider(server, title="Group: r1")
        provider.on_session_switch("s2", parent_session_id="s1", reset=False, reason="compression")
        provider.prefetch("What is due?")
        self.assertEqual(server.to("/plugin/memory/recall")[0]["body"]["session"], "s2")
        self.assertEqual(server.to("/plugin/memory/recall")[0]["body"]["args"]["session_title"], "Group: r1")
        provider.on_session_switch("s3", reset=True)
        provider.prefetch("What is due?")
        self.assertIsNone(server.to("/plugin/memory/recall")[1]["body"]["args"]["session_title"])

    def test_each_tool_calls_its_own_route_with_the_session_and_its_title(self):
        server = Server({"/plugin/tools/memory_search": {"ok": True, "result": [{"id": "c1", "fact": "x"}]}})
        provider = self.provider(server, title="Group: r1")
        self.assertEqual([tool["name"] for tool in provider.get_tool_schemas()], BOT_TOOLS)
        answer = provider.handle_tool_call("memory_search", {"query": "launch date", "memory": "group"})
        self.assertEqual(json.loads(answer), {"ok": True, "result": [{"id": "c1", "fact": "x"}]})
        for tool in BOT_TOOLS[1:]:
            provider.handle_tool_call(tool, {"id": "c1"})
        self.assertEqual([call["path"] for call in server.calls[1:]], [f"/plugin/tools/{tool}" for tool in BOT_TOOLS])
        self.assertEqual(
            server.to("/plugin/tools/memory_search")[0]["body"],
            {
                "profile": "ada",
                "args": {"query": "launch date", "memory": "group"},
                "session": "s1",
                "session_title": "Group: r1",
            },
        )
        self.assertEqual(server.to("/plugin/tools/memory_ask")[0]["timeout"], memory.ASK_TIMEOUT_S)

    def test_a_tool_says_memory_is_unavailable_when_the_server_does_not_answer(self):
        answer = json.loads(self.provider(unreachable).handle_tool_call("memory_save", {"fact": "x", "memory": "own"}))
        self.assertEqual(answer, {"ok": False, "error": memory.UNAVAILABLE})

    def test_the_memory_bot_alone_has_the_review_tools(self):
        self.memory_bot("memory-keeper")
        server = Server()
        keeper = self.provider(server, profile="memory-keeper")
        self.assertEqual([tool["name"] for tool in keeper.get_tool_schemas()], BOT_TOOLS + KEEPER_TOOLS)
        keeper.handle_tool_call("memory_read_session", {"session": "s9", "page": 2})
        self.assertEqual(server.to("/plugin/tools/memory_read_session")[0]["body"]["profile"], "memory-keeper")
        ada = self.provider(server)
        self.assertEqual([tool["name"] for tool in ada.get_tool_schemas()], BOT_TOOLS)
        answer = json.loads(ada.handle_tool_call("memory_sessions", {}))
        self.assertFalse(answer["ok"])
        self.assertEqual(server.to("/plugin/tools/memory_sessions"), [])

    def test_hermes_memory_manager_routes_turns_recall_and_tools_to_the_provider(self):
        # The manager serves only calls from the profile it bound, named by the home override.
        token = set_hermes_home_override(str(self.home))
        self.addCleanup(reset_hermes_home_override, token)
        server = Server({"/plugin/memory/recall": {"ok": True, "context": "Ayla prefers mornings."}})
        provider = memory.NovogentMemoryProvider(opener=server)
        manager = MemoryManager()
        manager.add_provider(provider)
        manager.initialize_all(
            session_id="s1",
            hermes_home=str(self.home),
            platform="novogent",
            agent_identity="ada",
            agent_context="primary",
            session_title="Bot Chat",
        )
        self.addCleanup(manager.shutdown_all)
        # The schemas Hermes shows the model, read after initialize, leave out the memory Bot's tools.
        self.assertEqual([tool["name"] for tool in manager.get_all_tool_schemas()], BOT_TOOLS)
        manager.on_turn_start(1, "When can we meet?", author_id="person:u1", author_name="Ayla", author_is_bot=False)
        self.assertEqual(manager.prefetch_all("When can we meet?", session_id="s1"), "Ayla prefers mornings.")
        author = {"id": "person:u1", "name": "Ayla", "is_bot": False}
        self.assertEqual(server.to("/plugin/memory/recall")[0]["body"]["args"]["author"], author)
        manager.sync_all("When can we meet?", "Tomorrow at 9.", session_id="s1", turn_author=author)
        self.assertTrue(manager.flush_pending(timeout=10))
        provider.shutdown()
        self.assertEqual(server.to("/plugin/memory/turn")[0]["body"]["args"]["author"], author)
        answer = json.loads(manager.handle_tool_call("memory_forget", {"id": "c1"}))
        self.assertEqual(answer, {"ok": True})
        # Routed (Hermes read the schemas before initialize), then refused for a Bot that is not the memory Bot.
        refused = json.loads(manager.handle_tool_call("memory_sessions", {}))
        self.assertEqual(refused, {"ok": False, "error": "memory_sessions is not one of your memory tools."})
        self.assertEqual(server.to("/plugin/tools/memory_sessions"), [])


if __name__ == "__main__":
    unittest.main()
