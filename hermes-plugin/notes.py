"""Text a Bot holds in its conversation instead of its system prompt, told once per version.

Hermes gives all plugins one small part of the system prompt together (8000 characters for a small
model) and keeps that prompt for as long as a session lasts. A `pre_llm_call` context has room of its own (10,000 characters per callback) and
stays in the conversation, stored with the message it came with. So a note goes in once, fenced by a
tag that names its version, and again only when its text changed or a summary took the old one out of
the conversation. Hermes summarizes in the middle of a turn too, and a routine's run or a card's worker
is one turn, so `keep` puts a note a request lost back into that request.
"""

import hashlib
from collections import OrderedDict

# Hermes writes a longer context to a file and leaves the model a preview
# (`agent/hook_output_spill.py`, `DEFAULT_MAX_CHARS`).
NOTE_MAX_CHARS = 10_000

# The notes each running turn works by, as text by tag. Hermes names a turn the same in
# `pre_llm_call` and `llm_request`, while a summary may give the session a new id in between.
_turns: OrderedDict[str, dict[str, str]] = OrderedDict()
# Turns kept, the least recently used going first: far more than one gateway runs at once.
TURNS_KEPT = 256


def version_of(text: str) -> str:
    """The version a note's text has: the same text is the same version."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]


def _opening(tag: str) -> str:
    return f'<{tag} version="'


def fenced(tag: str, text: str) -> str:
    """``text`` as the note `tag`, opened by its version."""
    return f'{_opening(tag)}{version_of(text)}">\n{text}\n</{tag}>'


def _sent(message) -> str:
    """What the model was sent as a person's message: the words, with the contexts added to them."""
    if not isinstance(message, dict) or message.get("role") != "user":
        return ""
    sent = message.get("api_content")
    if isinstance(sent, str) and sent:
        return sent
    content = message.get("content")
    if isinstance(content, list):
        return "\n".join(
            part["text"]
            for part in content
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        )
    return content if isinstance(content, str) else ""


def held_version(tag: str, history) -> str | None:
    """The version of the newest `tag` note still in the conversation; None when it holds none."""
    opening = _opening(tag)
    for message in reversed(list(history or ())):
        sent = _sent(message)
        at = sent.rfind(opening)
        if at >= 0:
            start = at + len(opening)
            return sent[start : start + 12]
    return None


def due(tag: str, text: str, history, turn_id="") -> dict | None:
    """The `pre_llm_call` answer that tells ``text``, or None while the conversation holds it."""
    if turn_id:
        _turns.setdefault(str(turn_id), {})[tag] = text
        while len(_turns) > TURNS_KEPT:
            _turns.popitem(last=False)
    if held_version(tag, history) == version_of(text):
        return None
    return {"context": fenced(tag, text)}


def standing(turn_id, tag: str) -> str:
    """The text of the `tag` note a running turn works by; empty when it has none."""
    return _turns.get(str(turn_id), {}).get(tag, "")


def rows_of(request) -> list | None:
    """The conversation in a provider's request; None for one without it."""
    if not isinstance(request, dict):
        return None
    # The Responses API calls the conversation `input`; the others, `messages`.
    rows = request.get("messages") or request.get("input")
    return rows if isinstance(rows, list) else None


def _add(message: dict, text: str) -> bool:
    """Adds ``text`` to a person's message as a provider takes it; False when it holds no words."""
    content = message.get("content")
    if isinstance(content, str):
        message["content"] = f"{content}\n\n{text}"
        return True
    for part in reversed(content if isinstance(content, list) else []):
        if isinstance(part, dict) and isinstance(part.get("text"), str):
            part["text"] = f"{part['text']}\n\n{text}"
            return True
    return False


def keep(request=None, turn_id="", **_kwargs):
    """`llm_request`: the turn's notes a summary took out, back in the message the turn answers.

    Only this request changes, never the stored conversation; the next turn's `due` tells them again.
    That message seldom changes before the turn ends, so the provider's prompt cache holds past it.
    """
    stand, rows = _turns.get(str(turn_id)), rows_of(request)
    if not stand or rows is None:
        return None
    _turns.move_to_end(str(turn_id))
    lost = [
        fenced(tag, text) for tag, text in stand.items() if held_version(tag, rows) != version_of(text)
    ]
    if not lost:
        return None
    for row in reversed(rows):
        if _sent(row) and _add(row, "\n\n".join(lost)):
            return {"request": request, "source": "novogent", "reason": "notes a summary took out"}
    return None
