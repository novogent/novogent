"""Text a Bot holds in its conversation instead of its system prompt, told once per version.

Hermes gives all plugins 8000 characters of system prompt together and keeps that prompt for as long
as a session lasts. A `pre_llm_call` context has room of its own (10,000 characters per callback) and
stays in the conversation, stored with the message it came with. So a note goes in once, fenced by a
tag that names its version, and again only when its text changed or a summary took the old one out of
the conversation.
"""

import hashlib

# Hermes writes a longer context to a file and leaves the model a preview
# (`agent/hook_output_spill.py`, `DEFAULT_MAX_CHARS`).
NOTE_MAX_CHARS = 10_000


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


def due(tag: str, text: str, history) -> dict | None:
    """The `pre_llm_call` answer that tells ``text``, or None while the conversation holds it."""
    if held_version(tag, history) == version_of(text):
        return None
    return {"context": fenced(tag, text)}
