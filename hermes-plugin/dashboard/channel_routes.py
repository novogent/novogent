"""What people write to a Bot in messaging apps: whom each stored conversation is with, its latest
messages and the passages that hold some words.

Hermes's own list says neither who wrote last nor which number stands behind a WhatsApp address. The
Novogent server asks here and decides who may read which conversation; nothing here does.
"""

import asyncio
import re
from collections.abc import Iterable
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

RECENT = 6
RECENT_CHARS = 1000
PAGE = 200
PAGES_MAX = 10
FOUND_MAX = 200
# How Hermes marks somebody's own words: not at all, as spoken, or as sent into a running turn.
SAID = (None, "", "voice", "steer")


class Listing(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    # What Hermes calls a session no messaging app brought.
    own: list[str] = Field(max_length=50)
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=50, ge=1, le=100)


class One(BaseModel):
    profile: str = Field(max_length=200)
    own: list[str] = Field(max_length=50)
    session: str = Field(min_length=1, max_length=200)


class Words(BaseModel):
    profile: str = Field(max_length=200)
    own: list[str] = Field(max_length=50)
    query: str = Field(min_length=1, max_length=400)


def _homes(profile: str) -> list[Path]:
    from hermes_cli.web_server_cron import _cron_profile_home
    from hermes_constants import get_routing_process_hermes_home

    return list(dict.fromkeys([Path(_cron_profile_home(profile)[1]), get_routing_process_hermes_home()]))


def _accounts(record, homes: Iterable[Path]) -> tuple[list[str], bool, str | None]:
    """Every id the app may know the other side by, whether they surely name one account, and the
    number of a WhatsApp one. A conversation without that proof may be anyone's."""
    origin = record.origin or {}
    alt = origin.get("user_id_alt")
    ids = [each for each in (record.user_id, alt) if isinstance(each, str) and each]
    if record.source != "whatsapp":
        # Signal names a person by number or by its own id, whichever it has, and WhatsApp's business
        # service by number or by an id of its own.
        sure = {"signal": bool(alt), "whatsapp_cloud": str(record.user_id).isdigit()}
        return ids, bool(record.user_id) and sure.get(record.source, True), None
    from gateway.whatsapp_identity import whatsapp_principals

    # WhatsApp may give an address without the number; only a bridge's own mapping names the number.
    addresses = {*ids, record.chat_id or ""}
    known = {pair for each in addresses for home in homes for pair in whatsapp_principals(each, home)}
    numbers = [number for kind, number in known if kind == "pn"]
    sure = len(numbers) == 1
    return sorted({number for _, number in known}), sure, numbers[0] if sure else None


def _text(content) -> str:
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        return ""
    parts = (part.get("text") for part in content if isinstance(part, dict))
    return "\n".join(part for part in parts if isinstance(part, str))


def _recent(store, session) -> list[dict]:
    """The latest messages, newest first; the server picks the last one a person would read."""
    from persistence.conversation.messages import TranscriptRead

    rows = store.messages.read_transcript(session, TranscriptRead(limit=RECENT * 4, latest=True))
    said = [row for row in rows if row.role in ("user", "assistant") and not row.compressed_summary]
    return [
        {"role": row.role, "text": text[:RECENT_CHARS], "at": row.timestamp, "kind": row.display_kind}
        for row in reversed(said)
        if (text := _text(row.content)).strip()
    ][:RECENT]


def _outside(store, session: str, own: list[str]):
    """The conversation as it goes on now, if one app brought all of it, else None: one begun in
    Novogent and gone on with in an app holds a person's own words, and so does a copy of it that
    the app's /branch made, which Hermes records as begun in the app."""
    # A conversation Hermes summarized goes on under a new id, and a list names it by its first row.
    found = record = store.sessions.get(store.lineage.tip(session))
    seen = set()
    while record is not None and record.session_id not in seen:
        seen.add(record.session_id)
        source = (record.source or "").strip().lower()
        if not source or source in own or record.source != found.source or record.created_source != record.source:
            return None
        # A new conversation (/new) names the one before it and copies nothing.
        before = None if record.reset_from else record.branched_from or record.parent_session_id
        if before is None:
            return found
        record = store.sessions.get(before)
    # What it was copied from is gone, so nobody can tell whose words it holds.
    return None


def _row(record, homes: list[Path]) -> dict:
    origin = record.origin or {}
    named = {key: value for key in ("user_name", "chat_name", "scope_id") if isinstance(value := origin.get(key), str)}
    accounts, sure, number = _accounts(record, homes)
    return {
        "id": str(record.session_id),
        "platform": record.source,
        "chat_type": record.chat_type or origin.get("chat_type"),
        "chat_id": record.chat_id,
        "accounts": accounts,
        "sure": sure,
        "number": number,
        "user_name": named.get("user_name"),
        "chat_name": named.get("chat_name") or record.display_name,
        "scope": named.get("scope_id"),
    }


def _store(profile: str):
    from hermes_cli.web_server_sessions import _open_session_db_for_profile

    return _open_session_db_for_profile(profile, read_only=True)


def _list(asked: Listing) -> dict:
    from persistence.conversation.sessions import SessionOrder, SessionQuery, SessionWindow

    homes = _homes(asked.profile)
    store = _store(asked.profile)
    try:
        entries = store.sessions.list_sessions(
            SessionQuery(
                exclude_sources=tuple(asked.own),
                include_archived=True,
                min_message_count=1,
                order=SessionOrder.LAST_ACTIVE,
            ),
            SessionWindow(limit=asked.limit, offset=asked.offset),
            compact_rows=True,
            include_preview=False,
        )
        return {
            "chats": [
                {
                    **_row(record, homes),
                    "last_active": entry.last_active,
                    "recent": _recent(store, record.session_id),
                }
                for entry in entries
                if (record := _outside(store, entry.session.session_id, asked.own))
            ],
            "next": asked.offset + asked.limit if len(entries) == asked.limit else None,
        }
    finally:
        store.close()


def _one(asked: One) -> dict:
    store = _store(asked.profile)
    try:
        record = _outside(store, asked.session, asked.own)
        if record is None:
            return {"chat": None}
        row = _row(record, _homes(asked.profile))
        return {"chat": {**row, "last_active": record.last_activity_at, "recent": _recent(store, record.session_id)}}
    finally:
        store.close()


def _words(asked: Words) -> dict:
    from persistence.conversation.search import SearchSort

    # Half a word finds the whole one, as in Hermes's own route.
    words = " ".join(
        word if word.startswith('"') or word.endswith("*") else word + "*"
        for word in re.findall(r'"[^"]*"|\S+', asked.query.strip())
    )
    homes = _homes(asked.profile)
    store = _store(asked.profile)
    try:
        chats: dict[str, dict | None] = {}
        found: list[dict] = []
        seen: set[str] = set()
        for page in range(PAGES_MAX):
            hits = store.search.search_messages(
                words,
                exclude_sources=asked.own,
                role_filter=["user", "assistant"],
                sort=SearchSort.NEWEST,
                limit=PAGE,
                offset=page * PAGE,
                fields=("id", "session_id", "role", "snippet", "timestamp"),
            )
            for hit in hits:
                session = str(hit.session_id)
                if session not in chats:
                    record = _outside(store, session, asked.own)
                    chats[session] = _row(record, homes) if record else None
                chat = chats[session]
                # The newest passage of each conversation; the page itself shows the rest.
                if chat is None or chat["id"] in seen or not hit.snippet:
                    continue
                window = store.messages.read_around(hit.session_id, hit.message_id, window=0).window
                # Hermes's own notes to the Bot are nobody's words.
                if not window or window[0].compressed_summary or window[0].display_kind not in SAID:
                    continue
                seen.add(chat["id"])
                found.append({"chat": chat, "role": hit.role, "snippet": hit.snippet, "at": hit.timestamp})
                if len(found) >= FOUND_MAX:
                    return {"found": found}
            if len(hits) < PAGE:
                break
        return {"found": found}
    finally:
        store.close()


@router.post("/channels/chats")
async def chats(request: Listing) -> dict:
    return await asyncio.to_thread(_list, request)


@router.post("/channels/chat")
async def chat(request: One) -> dict:
    return await asyncio.to_thread(_one, request)


@router.post("/channels/words")
async def words(request: Words) -> dict:
    return await asyncio.to_thread(_words, request)
