"""What Hermes keeps of the helpers a Bot sent off and serves on no route of its own.

A helper a limit or a restart cut off waits, with `delegation.auto_resume` on, until Hermes continues
it. Hermes tells only the Bot, in `delegate_task(action='list')`; `waiting` tells the chat, and
`cancel` is what that tool's `stop` does to one, because the gateway's own stop reaches live ones only.

The message that brings helpers back names the batch and each one's place in it, not the helper's id,
which is what Hermes's gateway reads a finished helper's steps by. `reported` answers that id. It opens
nothing: the gateway proves that the helper belongs to the chat it is then asked about.
"""

import asyncio

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()


class Reported(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    batch: str = Field(min_length=1, max_length=200)
    index: int = Field(ge=0, le=10_000)


def _reported(asked: Reported) -> str | None:
    from hermes_cli.web_server_sessions import _open_session_db_for_profile

    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        route = store.coordination.get_delegation_route(delegation_id=asked.batch)
    finally:
        store.close()
    result = route.result if route and isinstance(route.result, dict) else {}
    results = result.get("results")
    if not isinstance(results, list):
        results = [{**result, "task_index": 0}]
    for each in results:
        if isinstance(each, dict) and each.get("task_index", 0) == asked.index:
            helper = each.get("subagent_id")
            return helper if isinstance(helper, str) and helper else None
    return None


class Chat(BaseModel):
    profile: str = Field(max_length=200)
    # The stored session of the chat the helpers were sent off in.
    session: str = Field(min_length=1, max_length=200)


class Waiting(Chat):
    helper: str = Field(min_length=1, max_length=256)


def _in_profile(profile: str, read):
    from hermes_cli.web_routers._common import _config_profile_scope

    with _config_profile_scope(profile, named=True):
        return read()


def _segments(profile: str, session: str) -> set[str]:
    """The chat's stored sessions: Hermes opens a new one each time it summarizes a long chat."""
    from hermes_cli.web_server_sessions import _open_session_db_for_profile

    store = _open_session_db_for_profile(profile, read_only=True)
    try:
        return {session, *(str(each) for each in store.lineage.resume_lineage_ids(session))}
    finally:
        store.close()


def _waiting(chat: Chat) -> list[dict]:
    from agent.subagents import auto_resume
    from agent.subagents.resumable import AUTO_AT

    def read():
        if not auto_resume.enabled():
            return []
        rows = auto_resume._write(lambda ledger: ledger.list_waiting_subagents()) or ()
        return [
            (row.subagent_id, dict(row.document))
            for row in rows
            if not row.document.get("auto_off") and not auto_resume.give_up_reason(dict(row.document))
        ]

    rows = _in_profile(chat.profile, read)
    mine = _segments(chat.profile, chat.session) if rows else set()
    return [
        {
            "id": helper,
            "goal": str(record.get("goal") or ""),
            # In seconds; None for one that goes on as soon as the gateway is back.
            "at": record.get("next_attempt_at") if record.get("resume_mode") == AUTO_AT else None,
        }
        for helper, record in rows
        if mine.intersection(record.get("owners") or ())
    ]


def _cancel(asked: Waiting) -> bool:
    from agent.subagents import auto_resume

    mine = _segments(asked.profile, asked.session)

    def dismiss(ledger):
        # Hermes writes only on the row as it was read, so one that moved in between is read again.
        for _ in range(5):
            stored = ledger.get_subagent(subagent_id=asked.helper)
            if stored is None or not mine.intersection(stored.document.get("owners") or ()):
                return False
            if ledger.dismiss_subagent(expected=stored, note="stopped by a person"):
                return True
        return False

    return bool(_in_profile(asked.profile, lambda: auto_resume._write(dismiss)))


@router.post("/helpers/waiting")
async def waiting(chat: Chat) -> dict:
    return {"helpers": await asyncio.to_thread(_waiting, chat)}


@router.post("/helpers/cancel")
async def cancel(asked: Waiting) -> dict:
    return {"cancelled": await asyncio.to_thread(_cancel, asked)}


@router.post("/helpers/reported")
async def reported(asked: Reported) -> dict:
    return {"helper": await asyncio.to_thread(_reported, asked)}
