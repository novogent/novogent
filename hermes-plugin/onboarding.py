"""Where the owner's setup stands, told to the main Bot in the owner's own conversations.

The Novogent server keeps the steps and answers for the turn: it names the next one while the setup
runs, and nothing for another Bot, another person, a routine or a group. The note (notes.py) goes in
again only when a step was settled, so a chat that stays on one step is told once.
"""

from . import company, notes, turns

TAG = "novogent-setup"
WAIT_S = 5
OVER = (
    "The setup an earlier note of this kind described has ended. Bring none of its steps up again "
    "unless the person asks."
)


def ask(session_id="", turn_id="") -> str | None:
    """The server's note for this turn, empty when there is none; None when it did not answer."""
    try:
        answer = company.call_server(
            company._root(), "onboarding_note", company._profile(), {},
            session=session_id or None, turn=turn_id or None, timeout=WAIT_S,
        )
    except Exception:
        return None
    result = answer.get("result") if answer.get("ok") is True else None
    text = result.get("text") if isinstance(result, dict) else None
    return text if isinstance(text, str) else None


def telling(in_child=lambda: False):
    """`pre_llm_call`: the setup's next step, when this conversation does not hold it as it stands."""

    def tell(session_id="", turn_id="", conversation_history=None, **_kwargs):
        # A routine, a card and a helper talk with nobody.
        if not session_id or in_child() or turns.current_run():
            return None
        text = ask(session_id, turn_id)
        if text:
            return notes.due(TAG, text, conversation_history, turn_id)
        if text is None or notes.held_version(TAG, conversation_history) is None:
            return None
        return notes.due(TAG, OVER, conversation_history, turn_id)

    return tell
