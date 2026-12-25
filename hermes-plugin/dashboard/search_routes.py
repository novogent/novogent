"""The passages of a Bot's chats that hold some words, by writer and by when they were written.

Hermes's own search route gives one passage a chat and takes neither a writer nor a date, and a Bot
has one chat without an end. The Novogent server asks here instead; it decides whose words each
passage is and who may read it.
"""

import asyncio
import re
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

PER_WRITER = 3
PASSAGES_MAX = 200
PAGE = 500
PAGES_MAX = 20
# Enough of a message to hold the name label it was stored with.
START_CHARS = 240


class Search(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    query: str = Field(min_length=1, max_length=400)
    sources: list[str] = Field(min_length=1, max_length=20)
    role: Literal["user", "assistant"] | None = None
    # When the message was written, in seconds: from `after`, up to but without `before`.
    after: float | None = None
    before: float | None = None


def _text(content) -> str:
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        return ""
    parts = (part.get("text") for part in content if isinstance(part, dict))
    return "\n".join(part for part in parts if isinstance(part, str))


def _submissions(metadata) -> list[str]:
    """The submissions a person's row holds, each of which names who sent it."""
    if not isinstance(metadata, dict):
        return []
    rest = metadata.get("submission_ids")
    named = [metadata.get("submission_id"), *(rest if isinstance(rest, list) else [])]
    return list(dict.fromkeys(each for each in named if isinstance(each, str)))


def _passages(asked: Search) -> list[dict]:
    from hermes_cli.web_server_sessions import _open_session_db_for_profile
    from persistence.conversation.search import SearchSort

    # Half a word finds the whole one, as in Hermes's own route.
    words = " ".join(
        word if word.startswith('"') or word.endswith("*") else word + "*"
        for word in re.findall(r'"[^"]*"|\S+', asked.query.strip())
    )
    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        # A chat Hermes summarized goes on under a new id; its passages belong to the one it has now.
        chats: dict[str, tuple] = {}

        def chat_of(session: str) -> tuple:
            if session not in chats:
                now = str(store.lineage.tip(session))
                chats[session] = (now, store.sessions.get(now))
            return chats[session]

        found: list[dict] = []
        kept: dict[tuple, int] = {}
        seen: set = set()
        for page in range(PAGES_MAX):
            hits = store.search.search_messages(
                words,
                source_filter=asked.sources,
                role_filter=[asked.role] if asked.role else ["user", "assistant"],
                sort=SearchSort.NEWEST,
                limit=PAGE,
                offset=page * PAGE,
                # Its own `after_ts` and `before_ts` bound when the chat began, not the message.
                fields=("id", "session_id", "role", "snippet", "timestamp"),
            )
            for hit in hits:
                at = hit.timestamp or 0
                if asked.after is not None and at < asked.after:
                    return found
                if (asked.before is not None and at >= asked.before) or not hit.snippet:
                    continue
                session, record = chat_of(str(hit.session_id))
                if record is None or (hit.role == "assistant" and kept.get((session, "assistant"), 0) >= PER_WRITER):
                    continue
                window = store.messages.read_around(hit.session_id, hit.message_id, window=0).window
                if not window or window[0].compressed_summary:
                    continue
                row = window[0]
                # A summary can leave the same message twice: put away, and copied into what goes on.
                same = (session, row.message_uid or (hit.role, at, hit.snippet))
                if same in seen:
                    continue
                seen.add(same)
                text = _text(row.content)
                sent = _submissions(row.display_metadata) if hit.role == "user" else []
                label = re.match(r"(?:\[User message\]\n)?\[([^\[\]|\r\n]{1,200})\]", text)
                named = tuple(sorted({each.split("/", 1)[0] for each in sent if "/" in each}))
                writer = "assistant" if hit.role == "assistant" else named or (label and label[1]) or ""
                if kept.get((session, writer), 0) >= PER_WRITER:
                    continue
                kept[(session, writer)] = kept.get((session, writer), 0) + 1
                found.append({
                    "id": session,
                    "title": record.title,
                    "source": record.source,
                    "role": hit.role,
                    "snippet": hit.snippet,
                    "at": hit.timestamp,
                    "start": text[:START_CHARS] if hit.role == "user" else "",
                    "submissions": sent[:50],
                })
                if len(found) >= PASSAGES_MAX:
                    return found
            if len(hits) < PAGE:
                break
        return found
    finally:
        store.close()


@router.post("/search/passages")
async def passages(request: Search) -> dict:
    return {"passages": await asyncio.to_thread(_passages, request)}
