"""How the people of a workspace want their Bots to work, told to a Bot in its conversation.

People write working rules for everyone, for a team, for one Bot or for themselves (ADR-030). Which of
them hold depends on whose turn it is, so the Novogent server answers for each one, and the note
(notes.py) goes in again only when that answer changed. A routine's run and a card's get them too, and
so does a helper a Bot hands a step to: it holds what its Bot's turn holds.

While the server is away a conversation keeps the rules it has. A new one gets the copy this Bot kept
from the last answer, which leaves out what a person wrote for themselves: a file is read by any turn.
"""

import os
import tempfile
from collections import OrderedDict
from datetime import datetime
from pathlib import Path

from . import company, notes, turns

TAG = "novogent-rules"
WAIT_S = 5
COPIES = "rules"
AWAY = "The Novogent server does not answer. These are the rules as of {when}.\n\n"

# What the helpers of each running session hold, by session: a helper's own session is new to the
# server, and it starts in the process of the session that briefed it.
_helpers: OrderedDict[str, str] = OrderedDict()
SESSIONS_KEPT = 256


def ask(session_id="", turn_id="") -> dict | None:
    """The rules that hold in this turn, as the server wrote them; None when it did not answer."""
    try:
        answer = company.call_server(
            company._root(), "work_rules", company._profile(), {},
            session=session_id or None, turn=turn_id or None, run=turns.current_run(), timeout=WAIT_S,
        )
    except Exception:
        return None
    result = answer.get("result") if answer.get("ok") is True else None
    parts = ("text", "helper", "copy")
    if not isinstance(result, dict) or not all(isinstance(result.get(part), str) for part in parts):
        return None
    return result


def _copy() -> Path:
    return company._root() / "novogent" / COPIES / f"{company._profile()}.md"


def keep_copy(text: str) -> None:
    """Keeps ``text`` for a turn without the server; its time says when the server last confirmed it."""
    try:
        path = _copy()
        if path.is_file() and path.read_text(encoding="utf-8") == text:
            os.utime(path)
            return
        path.parent.mkdir(mode=0o700, exist_ok=True)
        # Two turns of one Bot may write at once, and a reader must never find half a file.
        handle, name = tempfile.mkstemp(dir=path.parent)
        with os.fdopen(handle, "w", encoding="utf-8") as file:
            file.write(text)
        os.replace(name, path)
    except OSError:
        # The turn has its rules; only a later one without the server would miss them.
        pass


def read_copy() -> str:
    """The rules of the last answer, saying how old they are; empty while there was none."""
    try:
        path = _copy()
        text = path.read_text(encoding="utf-8")
        when = datetime.fromtimestamp(path.stat().st_mtime).strftime("%Y-%m-%d %H:%M")
    except OSError:
        return ""
    return AWAY.format(when=when) + text if text else ""


def _hand_down(session_id: str, text: str) -> None:
    if not session_id:
        return
    _helpers[session_id] = text
    _helpers.move_to_end(session_id)
    while len(_helpers) > SESSIONS_KEPT:
        _helpers.popitem(last=False)


def telling(in_child=lambda: False):
    """`pre_llm_call`: the working rules, when this conversation does not hold them as they stand."""

    def tell(session_id="", turn_id="", conversation_history=None, parent_session_id="", **_kwargs):
        if in_child():
            text = _helpers.get(parent_session_id) or read_copy()
            # A helper may brief helpers of its own.
            _hand_down(session_id, text)
            return notes.due(TAG, text, conversation_history, turn_id) if text else None
        answer = ask(session_id, turn_id)
        if answer:
            keep_copy(answer["copy"])
            _hand_down(session_id, answer["helper"])
            return notes.due(TAG, answer["text"], conversation_history, turn_id)
        if notes.held_version(TAG, conversation_history) is not None:
            return None
        text = read_copy()
        _hand_down(session_id, text)
        return notes.due(TAG, text, conversation_history, turn_id) if text else None

    return tell
