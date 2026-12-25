"""Lists what each of a Bot's sessions used, and which routine, card or conversation it was for.

Hermes's session list leaves out helpers, continuations and hidden sessions, and its analytics name
no session. The Novogent server reads both here, so that every call of a Bot counts for some work.
"""

import asyncio
import json
from collections import defaultdict

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

CARD_REQUEST = "kanban:"

# Sessions with a chat id of their own that no person holds.
NOBODY_THERE = {"cron", "kanban", "bot_room", "subagent", "webhook"}

COUNTERS = {
    "calls": "api_call_count",
    "input": "input_tokens",
    "output": "output_tokens",
    "cache_read": "cache_read_tokens",
    "cache_write": "cache_write_tokens",
    "reasoning": "reasoning_tokens",
    "estimated": "estimated_cost_usd",
    "actual": "actual_cost_usd",
    "status": "cost_status",
}

# The newest rows of a conversation that are read for its times.
TIMED_ROWS = 2_000


class Times(BaseModel):
    profile: str = Field(max_length=200)
    sessions: list[str] = Field(max_length=100)
    since: float = Field(ge=0)


class Work(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    since: float = Field(ge=0)
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=500, ge=1, le=500)


def _root(get, record):
    """The session a record's work began in, and whether a helper did the work.

    A topic branched off a conversation is work of its own. Continuations, resets and helpers belong
    to what they came from. A parent somebody deleted ends the walk.
    """
    from persistence.conversation.sessions import SessionLineageKind

    helper = record.source == "subagent"
    seen = {str(record.session_id)}
    while record.parent_session_id and str(record.parent_session_id) not in seen:
        above = record.parent_session_id
        if record.lineage_kind is SessionLineageKind.BRANCH and record.branched_from == above:
            break
        if record.lineage_kind is SessionLineageKind.DELEGATE and record.lineage_origin_id == above:
            helper = True
        parent = get(above)
        if parent is None:
            break
        seen.add(str(above))
        record = parent
    return record, helper


def _receipt(store, session_id):
    from persistence.core.errors import AuthorityRefusal

    try:
        return store.bindings.receipt(session_id)
    except AuthorityRefusal:
        return None


def _card(receipt) -> str | None:
    """The card whose run Hermes's dispatcher opened the session for: `kanban:["board","card",run]`."""
    request = str(receipt.request_id or "") if receipt else ""
    if not request.startswith(CARD_REQUEST):
        return None
    try:
        return str(json.loads(request[len(CARD_REQUEST):])[1])
    except (ValueError, IndexError, KeyError, TypeError):
        return None


def _origin(store, root) -> dict:
    receipt = _receipt(store, root.session_id)
    title = root.title
    # Compression moves the title on to the conversation's newest part.
    if not title and receipt and receipt.current_target != root.session_id:
        title = store.sessions.get_title(receipt.current_target)
    run = store.sessions.cron_run_identity(root.session_id) if root.source == "cron" else None
    return {
        "root": str(root.session_id),
        "source": root.source,
        "title": title,
        # Somebody writes to the Bot there from another app.
        "messaging": bool(root.chat_id) and root.source not in NOBODY_THERE,
        "routine": run.cron_job_id if run else None,
        "card": _card(receipt) if root.source == "kanban" else None,
    }


def _used(row: dict) -> dict:
    return {
        "model": row.get("model"),
        "provider": row.get("billing_provider"),
        **{name: row.get(column) for name, column in COUNTERS.items()},
    }


def _own_counters(record) -> dict:
    """The session's own sums, for a store from before Hermes kept a row for each route."""
    return _used({
        "model": record.model,
        "billing_provider": record.billing_provider,
        **{column: getattr(record, column) for column in COUNTERS.values()},
    })


def _page(asked: Work) -> dict:
    from hermes_cli.web_server_sessions import _open_session_db_for_profile
    from persistence.conversation.sessions import SessionOrder, SessionQuery, SessionWindow

    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        listed = store.sessions.list_sessions(
            SessionQuery(
                include_children=True,
                include_archived=True,
                include_hidden=True,
                project_compression_tips=False,
                order=SessionOrder.LAST_ACTIVE,
            ),
            SessionWindow(limit=asked.limit + 1, offset=asked.offset),
            compact_rows=True,
            include_preview=False,
        )
        # Hermes orders a compressed conversation's first part by its newest one, so a part that has
        # not moved since stands among those that have.
        page = [
            (entry.session, at)
            for entry in listed[: asked.limit]
            if (at := entry.last_active or entry.session.started_at) >= asked.since
        ]
        used = defaultdict(list)
        if page:
            first = min(record.started_at for record, _ in page)
            for row in store.usage_analytics.insight_model_usage(started_since=first):
                used[str(row["session_id"])].append(_used(row))
        records = {str(record.session_id): record for record, _ in page}
        origins: dict[str, dict] = {}

        def get(session_id):
            key = str(session_id)
            if key not in records:
                records[key] = store.sessions.get(session_id)
            return records[key]

        sessions = []
        for record, at in page:
            root, helper = _root(get, record)
            key = str(root.session_id)
            if key not in origins:
                origins[key] = _origin(store, root)
            session = str(record.session_id)
            sessions.append({
                **origins[key],
                "id": session,
                "helper": helper,
                "started": record.started_at,
                "ended": record.ended_at,
                "active": at,
                "used": used.get(session) or [_own_counters(record)],
            })
        return {"sessions": sessions, "more": bool(page) and len(listed) > asked.limit}
    finally:
        store.close()


@router.post("/usage/work")
async def work(asked: Work) -> dict:
    return await asyncio.to_thread(_page, asked)


def _replies(rows, since: float) -> list[list[float]]:
    """From each message to the last row before the next one; a message without a reply is none."""
    spans, began, last = [], None, None
    for row in rows:
        if row.role != "user":
            began, last = row.timestamp if began is None else began, row.timestamp
            continue
        if last is not None:
            spans.append([began, last])
        began, last = row.timestamp, None
    if last is not None:
        spans.append([began, last])
    return [[begin, max(begin, end)] for begin, end in spans if end > since]


def _times(asked: Times) -> list[dict]:
    from hermes_cli.web_server_sessions import _open_session_db_for_profile
    from persistence.conversation.messages import TranscriptRead, TranscriptView

    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        found = []
        for session in asked.sessions:
            # A person may have deleted the conversation since.
            if store.sessions.get(session) is None:
                continue
            rows = store.messages.read_transcript(
                session,
                TranscriptRead(view=TranscriptView.DISPLAY, latest=True, limit=TIMED_ROWS, tool_preview_chars=1),
            )
            found.append({"session": session, "spans": _replies(rows, asked.since)})
        return found
    finally:
        store.close()


@router.post("/usage/times")
async def times(asked: Times) -> dict:
    """When the Bot answered in each conversation, without a word of what was said."""
    return {"times": await asyncio.to_thread(_times, asked)}
