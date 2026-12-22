"""Keeps the people who work with one Bot apart, where Hermes itself has no notion of a person.

`session_search` reads every session of the profile and the `memory` tool writes notes every session
starts with. The Novogent server marks a Bot that several people work with (`packages/hermes/src/apart.ts`);
from then on neither runs, and the Bot changes a skill, which everyone's sessions load, only for
someone who may manage it.
"""

from . import company, turns

KEY = "kept_apart"
HIDDEN = {
    "session_search": (
        "Several people work with you, and other sessions may be another person's, so they cannot be "
        "searched. Use this conversation, memory_search and the board."
    ),
    "memory": (
        "Several people work with you, so notes every conversation would read are off. Save what this "
        "person will need again with keep_notes."
    ),
}
TEACHES = "skill_manage"
UNCHECKED = "Novogent could not check who may change this skill, so nothing was changed. Carry on without it."


def kept(get_config) -> bool:
    """Whether several people work with the Bot; a mark that cannot be read counts as one that is there."""
    try:
        return bool(get_config(KEY))
    except Exception:
        return True


def gate(get_config):
    """Hermes's `pre_tool_call` for what would carry one person's words to another."""

    def check(tool_name="", session_id="", turn_id="", **_kwargs):
        if tool_name != TEACHES and tool_name not in HIDDEN:
            return None
        if not kept(get_config):
            return None
        if tool_name in HIDDEN:
            return {"action": "block", "message": HIDDEN[tool_name]}
        try:
            answer = company.call_server(
                company._root(), "may_teach", company._profile(), {},
                session=session_id or None, turn=turn_id or None, run=turns.current_run(),
            )
        except Exception:
            return {"action": "block", "message": UNCHECKED}
        if answer.get("ok") is True and answer.get("result") == {"allowed": True}:
            return None
        error = answer.get("error")
        return {"action": "block", "message": error if isinstance(error, str) and error else UNCHECKED}

    return check
