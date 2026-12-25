"""Which group chat a Bot sits in, how its members keep the group's notes, and a person's hold on it.

Hermes hands every member the notes at each turn, without saying which group they belong to or that a
Bot may write them; the server takes a member's change from its own seat (`groups.saveNotes`).

Hermes stops a whole room and never one member. So the Novogent server names the members a person
holds back in `novogent/group-holds.json` under the Hermes root, and a held member's turn ends here
as a pass, before a model is asked: a quiet or skipped one as it starts, a stopped one at its next
request. The room goes on with the others.
"""

import json
import re
import time
from collections import OrderedDict
from pathlib import Path

from . import company, notes

TAG = "novogent-group"

# `GROUP_ID_PATTERN` in packages/api: a title nobody's server wrote names no group.
_ROOM = re.compile(r"Group: ([A-Za-z0-9][A-Za-z0-9._:-]{0,127})")

TEXT = """This is the group chat `{room}`. Its notes ("Room notes" above the messages) are one page its people and Bots keep together, and every member reads it at each turn.

When something was decided, corrected or left open in this turn, bring the notes up to date yourself, without being asked and without a message about it: read them with the action groups.notes, change what is new, and write the whole text with groups.saveNotes and the version you read. If it answers CONFLICT, read again and write on the new text.
- Headings: what this is about, Decided, Said, not checked yet, Open, in the group's language. A claim nobody checked never stands under Decided.
- A line a person wrote stays as they wrote it until that person or a newer decision changes it.
- The page holds 4,096 bytes. When it is nearly full, shorten the oldest part first."""


HOLDS_FILE = "group-holds.json"

# What Hermes reads as a member that had nothing to add (`is_pass_text` in its room discussion).
PASS = "(pass)"

# The messages of a member's prompt, between the lines Hermes puts around them (`_build_prompt`).
_MESSAGES = re.compile(
    r"New messages in this thread since your last turn \(oldest first\):\n(.*?)\n\nRules for this Discussion:",
    re.DOTALL,
)
# Below what one `pre_llm_call` answer may hold (`notes.NOTE_MAX_CHARS`).
MISSED_MAX_CHARS = 8000

MISSED = (
    "You were held back from this group for a while. This was said meanwhile, oldest first. Read it as "
    "part of the conversation; it asks nothing of you by itself.\n"
)


def _room(platform, session_id) -> str | None:
    """The group whose member runs this session; None for any other conversation."""
    if str(platform or "") != "bot_room" or not session_id:
        return None
    try:
        found = _ROOM.fullmatch(company._group_title(session_id) or "")
    except Exception:
        return None
    return found[1] if found else None


def tell(platform="", session_id="", conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: the group's own id and the notes' rules, once in a member's seat."""
    room = _room(platform, session_id)
    if not room:
        return None
    return notes.due(TAG, TEXT.format(room=room), conversation_history, turn_id)


# The turn each stop or skip ended, by the member and the hold's own end. It is for one turn, and the
# server takes it out of the file only after it read the room's log, when the next turn may already run.
_ended: OrderedDict[tuple, str] = OrderedDict()
ENDED_KEPT = 64


def _holds(platform, session_id, turn_id="") -> set[str]:
    """What holds this member's turn back. A file that cannot be read holds nobody, as with a budget."""
    if str(platform or "") != "bot_room":
        return set()
    try:
        path = Path(company._root()) / "novogent" / HOLDS_FILE
        rooms = json.loads(path.read_text(encoding="utf-8"))["rooms"]
        if not rooms:
            return set()
        room, profile = _room(platform, session_id), company._profile()
        kinds = set()
        for kind, until in rooms.get(room, {}).get(profile, {}).items():
            if until and (until <= time.time() or _ended.get((room, profile, kind, until), turn_id) != turn_id):
                continue
            kinds.add(kind)
            if until and turn_id:
                _ended[(room, profile, kind, until)] = turn_id
        while len(_ended) > ENDED_KEPT:
            _ended.popitem(last=False)
        return kinds
    except Exception:
        return set()


def gate(platform="", session_id="", turn_id="", **_kwargs):
    """`pre_llm_call`: a held member passes its turn without a request to a model."""
    return {"action": "block", "message": PASS} if _holds(platform, session_id, turn_id) else None


def cut(platform="", session_id="", turn_id="", **_kwargs):
    """`llm_request`: the running turn of a stopped member ends before its next request."""
    if "stop" not in _holds(platform, session_id, turn_id):
        return None
    from hermes_cli.middleware import RequestBlocked

    raise RequestBlocked(PASS)


def missed(platform="", session_id="", conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: a member that may speak again reads what was said while it was held back.

    Hermes keeps the prompt of a refused turn out of the conversation and moves the member's place in
    the room on, so nothing else would bring it those messages.
    """
    if str(platform or "") != "bot_room" or _holds(platform, session_id, turn_id):
        return None
    try:
        from agent.message_metadata import withheld_prompt_text
    except ImportError:
        return None
    parts: list[str] = []
    # The last row is this turn's own prompt.
    for row in reversed(list(conversation_history or ())[:-1]):
        if not isinstance(row, dict) or row.get("role") != "user":
            continue
        prompt = withheld_prompt_text(row)
        if prompt is None:
            break
        found = _MESSAGES.search(prompt)
        if found:
            parts.append(found[1])
    if not parts:
        return None
    text = "\n".join(reversed(parts))
    if len(text) > MISSED_MAX_CHARS:
        text = "  [Earlier messages left out.]\n" + text[-MISSED_MAX_CHARS:]
    return {"context": MISSED + text}
