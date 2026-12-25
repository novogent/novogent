"""Novogent's memory provider (`novogent-memory`): a Bot's memory of itself, the people and Bots it
talks to, its groups and the company, kept by the Novogent server.

The provider holds no memory client and no key. It forwards to the server over the loopback channel
(`channel.py` in the plugin directory above): the session's cards at start, a recall before each
turn, each finished turn, each write to Hermes's built-in memory, and the memory tools. A server that
does not answer costs the turn its recall and nothing else; what the turn leaves to keep is sent again.
"""

from __future__ import annotations

import importlib.util
import json
import logging
import queue
import threading
from pathlib import Path
from typing import Any, Optional
from uuid import uuid4

from agent.memory_provider import MemoryProvider, spawn_context_thread

logger = logging.getLogger(__name__)

NAME = "novogent-memory"
# The server publishes the keeper's company Bot ID in this installation.
MEMORY_FILE = "memory.json"
CARDS_TIMEOUT_S = 3
RECALL_TIMEOUT_S = 4
# memory_ask runs a model call on the server.
ASK_TIMEOUT_S = 60
# The server waits for a slow memory service (25 s for a search, 30 s to keep a turn) and still answers.
TOOL_TIMEOUT_S = 40
# A write that was not kept is sent again after each of these waits, long enough for an update of the
# server or a restart of the memory service.
RETRY_S = (2, 10, 30, 60, 120, 300)
# Writes wait here while the server is slow; past this many a new one is dropped, as an outage drops it.
MAX_PENDING_WRITES = 64
DRAIN_TIMEOUT_S = 2

UNAVAILABLE = (
    "Memory cannot be reached right now, so nothing was searched or saved. Carry on with your work "
    "without it."
)


def _load_module(name):
    # Hermes imports this package under a synthetic namespace, where a relative import cannot reach
    # the plugin's own modules; every install links this directory from inside hermes-plugin/.
    path = Path(__file__).resolve().parent.parent / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"novogent_memory_{name}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


channel = _load_module("channel")
files = _load_module("files")

# How long a fact holds, as memory_save and memory_update take it.
_LAST_DAY = {
    "until": {
        "type": "string",
        "description": (
            "The last day the fact holds, as YYYY-MM-DD, when its words have one (closed until 6 "
            "January, away this week). From the next day on it is not recalled. Leave it out for a "
            "fact that stays; in memory_update leaving it out keeps the day and an empty text "
            "removes it."
        ),
    },
    "guessed": {
        "type": "boolean",
        "description": "True when you worked the last day out and nobody said it.",
    },
}


def _memory(description: str, *, reading: bool, memory_bot: bool) -> dict:
    # A team's key depends on the chart, which changes while a session runs, so the names are not
    # an enum: the server checks each one and its refusal lists the Bot's own.
    names = (["all", "below"] if reading else []) + ["own", "team", "team:<lead>", "group", "company"]
    if memory_bot:
        # The memory Bot also names any Bot's, group's or person's memory.
        names += ["bot:<Bot ID>", "group:<room id>", "person:<user id>"]
    return {"type": "string", "description": f"{description} One of {', '.join(names)}."}


def _tools(memory_bot: bool) -> list[dict[str, Any]]:
    which = (
        "Which memory: own (yours, with what you know about the people and Bots you talk to); "
        "team (the nearest team you are in, which every Bot in it reads) or team:<lead> for another "
        "team you are in, by the key your memory list and recalled memory show; group (the group of "
        "this group chat); or company (shared with every computer this company runs Novogent on, "
        "so every Bot reads it)."
    )
    reading = (
        f"{which} all searches every memory you read, including linked memories from other "
        "computers when this one has them (read-only); below searches the memories of the teams "
        "under you, which you read but do not write."
    )
    tools = [
        {
            "name": "memory_search",
            "description": (
                "Search memory for facts that bear on the work at hand. Use it before answering from "
                "what you believe you know, and before saving a fact, to find one to update instead. "
                "Each result carries the id memory_update and memory_forget take."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "What to look for, in a few words."},
                    "memory": {
                        **_memory(reading, reading=True, memory_bot=memory_bot),
                        "default": "all",
                    },
                },
                "required": ["query"],
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_save",
            "description": (
                "Save one durable fact: a decision, a preference, a standing arrangement, who does "
                "what. Save to own what you need, to team what your team's Bots should know, to group "
                "what the group should know, and to company only what every Bot on every computer "
                "should know; own, team and group stay private to this computer. Search first and "
                "update a fact that already exists; do not save passing details of this conversation."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "fact": {
                        "type": "string",
                        "description": "The fact, as one sentence that makes sense without this conversation.",
                    },
                    "memory": _memory(which, reading=False, memory_bot=memory_bot),
                    **_LAST_DAY,
                },
                "required": ["fact", "memory"],
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_share",
            "description": (
                "Ask the person writing whether others may know one thing they just told you. In a "
                "private conversation with several people in the company only their own yes puts a "
                "sentence in a shared memory. Use it when what they said concerns more people than "
                "them, such as a changed arrangement, an address or who does what now, and never for "
                "what is about them alone. Search the shared memory first: leave it if the fact is "
                "there, and name the one it contradicts. Ask once, at the end of the reply to that "
                "message. A card shows them the exact sentence, and it stays theirs alone without a "
                "yes, so do not save it with memory_save too."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "fact": {
                        "type": "string",
                        "maxLength": 300,
                        "description": (
                            "The sentence others would read, in the person's language. It makes sense "
                            "on its own and holds nothing else of this conversation: not who said it, "
                            "why it came up, or what else was said."
                        ),
                    },
                    "memory": {
                        "type": "string",
                        "description": (
                            "Who would know it: company (everyone, on every computer), or team or "
                            "team:<lead> for a team of yours, which only an owner or whoever leads "
                            "that team can share into."
                        ),
                    },
                    "contradicts": {
                        "type": "string",
                        "description": (
                            "The id memory_search gave of the fact in that memory this one contradicts "
                            "or replaces. The old one holds until somebody in charge chooses."
                        ),
                    },
                    **_LAST_DAY,
                },
                "required": ["fact", "memory"],
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_update",
            "description": "Correct a fact that is out of date or wrong. Take its id from memory_search.",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "description": "The fact's id from memory_search."},
                    "fact": {"type": "string", "description": "The fact as it should read now."},
                    **_LAST_DAY,
                },
                "required": ["id", "fact"],
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_forget",
            "description": "Remove a fact that is wrong or no longer true. Take its id from memory_search.",
            "parameters": {
                "type": "object",
                "properties": {"id": {"type": "string", "description": "The fact's id from memory_search."}},
                "required": ["id"],
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_ask",
            "description": (
                "Ask memory a question that needs reasoning over many facts, such as what a person "
                "prefers or how a matter developed. It is slow and costs a model call: use "
                "memory_search for a plain lookup."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "question": {"type": "string", "description": "The question, in full."},
                    "memory": _memory(
                        f"{which} Leave it out to ask your own.", reading=False, memory_bot=memory_bot
                    ),
                },
                "required": ["question"],
                "additionalProperties": False,
            },
        },
    ]
    if not memory_bot:
        return tools
    return tools + [
        {
            "name": "memory_sessions",
            "description": (
                "List the sessions with activity since your last review, or since the time given, "
                "each with the teams of its Bot nearest first (team:<lead> keys). Start your review "
                "with it to find what to read."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "since": {
                        "type": "string",
                        "description": "ISO 8601 with the time zone offset, such as 2026-12-03T03:00:00+03:00.",
                    }
                },
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_read_session",
            "description": (
                "Read one session's summary and messages, a page at a time, to find the durable facts "
                "worth saving and the saved ones it shows out of date."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "session": {"type": "string", "description": "The session's id from memory_sessions."},
                    "page": {"type": "integer", "minimum": 1, "description": "The page to read, from 1."},
                },
                "required": ["session"],
                "additionalProperties": False,
            },
        },
        {
            "name": "memory_consolidate",
            "description": (
                "Consolidate one memory after your review changed it: merge duplicates, drop outdated "
                "facts and refresh its summary. Call it once for each memory you changed."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "memory": _memory("The memory you changed.", reading=False, memory_bot=True),
                },
                "required": ["memory"],
                "additionalProperties": False,
            },
        },
    ]


TOOLS = _tools(memory_bot=False)
MEMORY_BOT_TOOLS = _tools(memory_bot=True)


def _text(value: Any) -> Optional[str]:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _author(author_id: Any, name: Any, is_bot: Any) -> Optional[dict[str, Any]]:
    """`{"id", "name", "is_bot"}` as the server takes it; None for a turn nobody is named on."""
    author_id, name = _text(author_id), _text(name)
    if not (author_id or name):
        return None
    return {"id": author_id, "name": name, "is_bot": bool(is_bot)}


def _context(answer: dict) -> str:
    context = answer.get("context")
    return context if answer.get("ok") is True and isinstance(context, str) else ""


def read_memory_bot(root: Path) -> Optional[str]:
    """The memory Bot's company ID, or None when this installation has no keeper."""
    try:
        data = json.loads((root / "novogent" / MEMORY_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    keeper = data.get("memory_bot") if isinstance(data, dict) else None
    return keeper if isinstance(keeper, str) else None


class NovogentMemoryProvider(MemoryProvider):
    """One instance per agent, bound to one profile by initialize(); see the ABC's multiplexing contract."""

    def __init__(self, opener=None):
        # A stand-in for the HTTP call in tests; None uses the channel's direct opener.
        self._opener = opener
        self._root: Optional[Path] = None
        self._profile: Optional[str] = None
        self._bot_id = ""
        self._session_id = ""
        self._session_title: Optional[str] = None
        self._platform: Optional[str] = None
        self._primary = True
        self._cards = ""
        self._author: Optional[dict[str, Any]] = None
        self._writes: Optional[queue.Queue] = None
        self._writer: Optional[threading.Thread] = None
        self._writer_lock = threading.Lock()
        self._closed = threading.Event()

    @property
    def name(self) -> str:
        return NAME

    def is_available(self) -> bool:
        from hermes_constants import get_default_hermes_root, get_hermes_home

        root = get_default_hermes_root(home=get_hermes_home()) if self._profile is None else self._root
        return root is not None and (root / "novogent" / channel.CHANNEL_FILE).is_file()

    def unavailable_reason(self) -> str:
        return "The Novogent server has not connected this Hermes yet (no novogent/server.json in the Hermes root)."

    def initialize(self, session_id: str, **kwargs) -> None:
        from hermes_constants import get_default_hermes_root, profile_layout_name

        if self._profile is not None:
            return
        home = kwargs.get("hermes_home")
        self._profile = _text(kwargs.get("agent_identity")) or ""
        if not home or not self._profile:
            return
        root = get_default_hermes_root(home=home)
        if self._profile == "default":
            if Path(home).resolve() != root.resolve():
                return
        elif profile_layout_name(Path(home)) != self._profile:
            return
        self._root = root
        self._bot_id, _ = files.workspace_for(root, self._profile)
        self._session_id = session_id or ""
        self._session_title = _text(kwargs.get("session_title"))
        self._platform = _text(kwargs.get("platform"))
        context = _text(kwargs.get("agent_context")) or "primary"
        self._primary = context == "primary"
        # A fork never shows the cards: Hermes keeps its prompt and recall off.
        if context != "subagent":
            answer = self._call(
                "memory",
                "cards",
                {"session_title": self._session_title, "platform": self._platform},
                session=self._session_id,
                timeout=CARDS_TIMEOUT_S,
            )
            self._cards = _context(answer)

    def system_prompt_block(self) -> str:
        return self._cards

    @property
    def _memory_bot(self) -> bool:
        if self._root is None or not self._bot_id:
            return False
        if read_memory_bot(self._root) != self._bot_id:
            return False
        bot_id, _ = files.workspace_for(self._root, self._profile)
        return self._bot_id == bot_id

    def on_turn_start(self, turn_number: int, message: str, **kwargs) -> None:
        # Hermes calls this right before prefetch() on the same turn, with the turn's own author.
        self._author = _author(kwargs.get("author_id"), kwargs.get("author_name"), kwargs.get("author_is_bot"))

    def prefetch(self, query: str, *, session_id: str = "") -> str:
        answer = self._call(
            "memory",
            "recall",
            {"query": query, "session_title": self._session_title, "author": self._author},
            session=session_id or self._session_id,
            timeout=RECALL_TIMEOUT_S,
        )
        return _context(answer)

    def sync_turn(
        self,
        user_content: str,
        assistant_content: str,
        *,
        session_id: str = "",
        messages: Optional[list[dict[str, Any]]] = None,
        turn_author: Optional[dict[str, Any]] = None,
    ) -> None:
        # The memory Bot's own turns stay out of the memory it keeps; cron, fork and flush runs are no
        # conversation. turn_author comes from the same value as on_turn_start's author, and this runs
        # on Hermes's worker after the next turn may have started, so the stored author is not used.
        if not self._primary or self._memory_bot:
            return
        author = (
            _author(turn_author.get("id"), turn_author.get("name"), turn_author.get("is_bot"))
            if isinstance(turn_author, dict)
            else None
        )
        self._enqueue(
            "turn",
            {
                "session_title": self._session_title,
                "platform": self._platform,
                "author": author,
                "user": user_content,
                "assistant": assistant_content,
            },
            session=session_id or self._session_id,
        )

    def on_memory_write(
        self, action: str, target: str, content: str, metadata: Optional[dict[str, Any]] = None
    ) -> None:
        metadata = metadata if isinstance(metadata, dict) else {}
        self._enqueue(
            "mirror",
            {
                "action": action,
                "target": target,
                "content": content,
                "previous": _text(metadata.get("previous_content")),
            },
            session=_text(metadata.get("session_id")) or self._session_id,
        )

    def on_session_switch(
        self,
        new_session_id: str,
        *,
        parent_session_id: str = "",
        reset: bool = False,
        rewound: bool = False,
        **kwargs,
    ) -> None:
        if new_session_id:
            self._session_id = new_session_id
        title = _text(kwargs.get("session_title"))
        if title is not None:
            self._session_title = title
        elif reset:
            # A new conversation is not the titled session (a Bot Chat or a group) it came from.
            self._session_title = None

    def get_tool_schemas(self) -> list[dict[str, Any]]:
        # Hermes routes tool calls by the list it reads before initialize() and shows the model the
        # list it reads after, so before initialize every tool is listed; handle_tool_call refuses
        # the memory Bot's own tools to any other Bot.
        if self._profile is None or self._memory_bot:
            return [dict(tool) for tool in MEMORY_BOT_TOOLS]
        return [dict(tool) for tool in TOOLS]

    def handle_tool_call(self, tool_name: str, args: dict[str, Any], **kwargs) -> str:
        offered = MEMORY_BOT_TOOLS if self._memory_bot else TOOLS
        if tool_name not in {tool["name"] for tool in offered}:
            return json.dumps({"ok": False, "error": f"{tool_name} is not one of your memory tools."})
        # The server finds the group of a group session from its title.
        answer = self._call(
            "tools",
            tool_name,
            args if isinstance(args, dict) else {},
            session=self._session_id,
            session_title=self._session_title,
            timeout=ASK_TIMEOUT_S if tool_name == "memory_ask" else TOOL_TIMEOUT_S,
        )
        if answer == {"ok": False, "error": channel.UNREACHABLE}:
            answer = {"ok": False, "error": UNAVAILABLE}
        return json.dumps(answer)

    def shutdown(self) -> None:
        with self._writer_lock:
            self._closed.set()
            writes, writer = self._writes, self._writer
        if writes is None or writer is None:
            return
        try:
            writes.put(None, timeout=DRAIN_TIMEOUT_S)
        except queue.Full:
            return
        writer.join(timeout=DRAIN_TIMEOUT_S)

    def _call(
        self,
        route: str,
        name: str,
        args: dict,
        *,
        session: str,
        timeout: float,
        session_title: Optional[str] = None,
    ) -> dict:
        """The server's answer; any failure is `{"ok": false}`, so no hook ever fails the turn."""
        if self._root is None:
            return {"ok": False, "error": channel.UNREACHABLE}
        options = {"opener": self._opener} if self._opener is not None else {}
        try:
            answer = channel.call_server(
                self._root,
                name,
                self._profile,
                args,
                route=route,
                session=session or None,
                session_title=session_title,
                timeout=timeout,
                **options,
            )
        except Exception as error:
            logger.debug("novogent-memory: %s/%s failed: %s", route, name, error)
            return {"ok": False, "error": channel.UNREACHABLE}
        return answer if isinstance(answer, dict) else {"ok": False, "error": channel.UNREACHABLE}

    def _enqueue(self, op: str, args: dict, *, session: str) -> None:
        """Sends a write on the provider's one writer thread, in order and off the turn."""
        with self._writer_lock:
            if self._closed.is_set() or self._root is None:
                return
            if self._writes is None:
                self._writes = queue.Queue(maxsize=MAX_PENDING_WRITES)
                self._writer = spawn_context_thread(
                    self._write_all, args=(self._writes,), name="novogent-memory-writer"
                )
                self._writer.start()
            writes = self._writes
        try:
            writes.put_nowait((op, {**args, "event_id": str(uuid4())}, session))
        except queue.Full:
            logger.debug("novogent-memory: %s dropped, %d writes already wait for the server", op, MAX_PENDING_WRITES)

    def _write_all(self, writes: queue.Queue) -> None:
        while True:
            item = writes.get()
            if item is None:
                return
            self._write(*item)

    def _write(self, op: str, args: dict, session: str) -> None:
        """Sends one write, and again under the same event id while nobody kept it. A server that
        cannot say whether it did is not asked again, and a closing session gives each write one try."""
        for delay in (*RETRY_S, None):
            answer = self._call("memory", op, args, session=session, timeout=TOOL_TIMEOUT_S)
            lost = answer.get("kept") is False or answer.get("error") == channel.UNREACHABLE
            if not lost:
                if answer.get("ok") is not True:
                    logger.debug("novogent-memory: %s not kept: %s", op, answer.get("error"))
                return
            if delay is None or self._closed.is_set():
                logger.warning("novogent-memory: %s dropped, memory did not answer", op)
                return
            self._closed.wait(delay)


def register(ctx) -> None:
    """Hermes calls this when `memory.provider` names `novogent-memory`; every load gets its own instance."""
    ctx.register_memory_provider(NovogentMemoryProvider())
