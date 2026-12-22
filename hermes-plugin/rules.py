"""How the people of a workspace want their Bots to work, told to a Bot in its conversation.

People write working rules for everyone, for a team or for themselves (ADR-030). Which of them hold
depends on whose turn it is, so the Novogent server answers for each one, and the note (notes.py) goes
in again only when that answer changed. A routine's run and a card's get them too.
"""

from . import company, notes

TAG = "novogent-rules"
WAIT_S = 5


def ask(session_id="", turn_id="") -> str:
    """The rules that hold in this turn, as the server wrote them; empty when it did not answer."""
    try:
        answer = company.call_server(
            company._root(), "work_rules", company._profile(), {},
            session=session_id or None, turn=turn_id or None, timeout=WAIT_S,
        )
    except Exception:
        # The rules the conversation holds stand until the server answers again.
        return ""
    result = answer.get("result") if answer.get("ok") is True else None
    text = result.get("text") if isinstance(result, dict) else None
    return text if isinstance(text, str) else ""


def telling(in_child=lambda: False):
    """`pre_llm_call`: the working rules, when this conversation does not hold them as they stand."""

    def tell(session_id="", turn_id="", conversation_history=None, **_kwargs):
        # A helper a Bot hands a step to works from its own brief.
        if in_child():
            return None
        text = ask(session_id, turn_id)
        return notes.due(TAG, text, conversation_history, turn_id) if text else None

    return tell
