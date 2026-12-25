"""Which group chat a Bot sits in, and how its members keep the group's notes.

Hermes hands every member the notes at each turn, without saying which group they belong to or that a
Bot may write them; the server takes a member's change from its own seat (`groups.saveNotes`).
"""

import re

from . import company, notes

TAG = "novogent-group"

# `GROUP_ID_PATTERN` in packages/api: a title nobody's server wrote names no group.
_ROOM = re.compile(r"Group: ([A-Za-z0-9][A-Za-z0-9._:-]{0,127})")

TEXT = """This is the group chat `{room}`. Its notes ("Room notes" above the messages) are one page its people and Bots keep together, and every member reads it at each turn.

When something was decided, corrected or left open in this turn, bring the notes up to date yourself, without being asked and without a message about it: read them with the action groups.notes, change what is new, and write the whole text with groups.saveNotes and the version you read. If it answers CONFLICT, read again and write on the new text.
- Headings: what this is about, Decided, Said, not checked yet, Open, in the group's language. A claim nobody checked never stands under Decided.
- A line a person wrote stays as they wrote it until that person or a newer decision changes it.
- The page holds 4,096 bytes. When it is nearly full, shorten the oldest part first."""


def tell(platform="", session_id="", conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: the group's own id and the notes' rules, once in a member's seat."""
    if str(platform or "") != "bot_room" or not session_id:
        return None
    try:
        found = _ROOM.fullmatch(company._group_title(session_id) or "")
    except Exception:
        return None
    if not found:
        return None
    return notes.due(TAG, TEXT.format(room=found[1]), conversation_history, turn_id)
