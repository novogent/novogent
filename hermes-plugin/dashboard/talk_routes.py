"""What a Bot asked its teammates in some of its sessions, and what came back.

Hermes serves a session's messages one conversation at a time, with a teammate's answer to
`message_agent` far from the question. The Novogent server asks here for the questions alone; it
decides who may read them.
"""

import asyncio
import json

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

TOOLS = frozenset({"ask_teammate", "message_agent"})
# Enough of any other tool's row to know it, since one can hold a whole file.
PREVIEW_CHARS = 200
TEXT_MAX = 8_000
ASKED_MAX = 200
# How many later parts of a summarized chat are searched for an answer that came after the summary.
LATER_PARTS = 3


class Session(BaseModel):
    id: str = Field(min_length=1, max_length=256)
    # Only these calls; every question of the session when left out.
    calls: list[str] | None = Field(default=None, max_length=100)


class Asked(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    sessions: list[Session] = Field(max_length=100)


def _object(value) -> dict:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return {}
    return value if isinstance(value, dict) else {}


def _text(value) -> str | None:
    return value[:TEXT_MAX] if isinstance(value, str) and value.strip() else None


def _calls(row):
    """Each question of an assistant's row as (call id, tool, arguments), one through Tool Search too."""
    for call in row.tool_calls if isinstance(row.tool_calls, list) else ():
        function = _object(call.get("function")) if isinstance(call, dict) else {}
        name, args = function.get("name"), _object(function.get("arguments"))
        inner = args.get("calls")
        if isinstance(inner, str):
            inner = _object('{"calls": ' + inner + "}").get("calls")
        if name == "tool_call" and isinstance(inner, list) and len(inner) == 1 and isinstance(inner[0], dict):
            name, args = inner[0].get("name"), _object(inner[0].get("arguments"))
        if name in TOOLS and call.get("id") and args.get("message"):
            yield str(call["id"]), name, args


def _delivered(rows, delivery: str, process: str) -> dict | None:
    """The end of a `message_agent` delivery out of the note that wakes the chat with it."""
    for row in rows:
        text = row.content if row.role == "user" and isinstance(row.content, str) else ""
        if not ((delivery and delivery in text) or (process and process in text)):
            continue
        output = text.partition("\nOutput:\n")[2].removesuffix("]").strip()
        for line in output.splitlines():
            told = _object(line)
            if told.get("reply") or told.get("error") or told.get("status"):
                return told
        if output:
            return {"reply": output}
    return None


def _ended(tool: str, args: dict, result, later) -> dict:
    """How a question ended: `answered`, `failed`, `told` (no answer was asked for), `elsewhere` (the
    answer went to the teammate's own chat), `waiting`, or `open` while the tool has not returned."""
    if result is None:
        return {"state": "open"}
    answer = _object(result.content)
    if tool == "ask_teammate":
        given = answer.get("result")
        if reply := _text(given.get("reply") if isinstance(given, dict) else None):
            return {"state": "answered", "reply": reply}
        if answer.get("ok") is True:
            return {"state": "elsewhere"}
        return {"state": "failed", "reply": _text(answer.get("error"))}
    if answer.get("error"):
        return {"state": "failed", "reply": _text(answer["error"])}
    if args.get("expects_reply") is False or answer.get("expects_reply") is False:
        return {"state": "told"}
    told = _delivered(later(), str(answer.get("delivery_id") or ""), str(answer.get("process_id") or ""))
    if told is None:
        return {"state": "waiting"}
    if reply := _text(told.get("reply")):
        return {"state": "answered", "reply": reply}
    if told.get("status") in ("queued", "claimed"):
        return {"state": "elsewhere"}
    return {"state": "failed", "reply": _text(told.get("error"))}


def _asked(asked: Asked) -> list[dict]:
    from hermes_cli.web_server_sessions import _open_session_db_for_profile
    from persistence.conversation.messages import TranscriptRead, TranscriptView

    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        read: dict[str, tuple] = {}

        def rows(session: str) -> tuple:
            # A person may have deleted the chat since.
            if session not in read and store.sessions.get(session) is None:
                read[session] = ()
            if session not in read:
                read[session] = store.messages.read_transcript(
                    session,
                    # A summary puts earlier rows away, and this view keeps them.
                    TranscriptRead(
                        view=TranscriptView.DISPLAY, tool_preview_chars=PREVIEW_CHARS,
                        extra_whole_tool_names=TOOLS | {"tool_call"},
                    ),
                )
            return read[session]

        def later(session: str, row_id: int):
            yield from (row for row in rows(session) if int(row.id) > row_id)
            parts = [str(each) for each in store.lineage.resume_lineage_ids(session)]
            after = parts[parts.index(session) + 1:] if session in parts else []
            for part in after[:LATER_PARTS]:
                yield from rows(part)

        found: dict[str, dict] = {}
        for session in asked.sessions:
            wanted = None if session.calls is None else set(session.calls)
            own = rows(session.id)
            results = {row.tool_call_id: row for row in own if row.role == "tool" and row.tool_call_id}
            for row in own:
                if row.role != "assistant":
                    continue
                for call, tool, args in _calls(row):
                    if call in found or (wanted is not None and call not in wanted):
                        continue
                    result = results.get(call)
                    found[call] = {
                        "session": session.id,
                        "call": call,
                        "to": str(args.get("teammate" if tool == "ask_teammate" else "target") or "")[:400],
                        "message": str(args["message"])[:TEXT_MAX],
                        "at": row.timestamp,
                        "reply": None,
                        **_ended(tool, args, result, lambda s=session.id, i=int(row.id): later(s, i)),
                    }
        return sorted(found.values(), key=lambda each: each["at"], reverse=True)[:ASKED_MAX]
    finally:
        store.close()


@router.post("/talk/asked")
async def asked(request: Asked) -> dict:
    return {"asked": await asyncio.to_thread(_asked, request)}
