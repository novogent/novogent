"""How a Bot's last reply came out in Novogent's chat, told to the Bot before its next turn.

A Bot never sees its reply drawn, so a widget line the chat cannot read, a page whose file it
cannot serve, a `MEDIA:` line naming a missing file, raw HTML, a picture from the web or a page
with unreadable text fails silently and repeats. Hermes has no check for what a client draws
(rung 3): the hook sends the last reply to the Novogent server, which reads it with the same parser
and file rules the chat uses and adds what people's screens measured of its pages, and the notes it
answers go into the turn. A Mermaid diagram that does not parse is not reported: only a browser can
draw one.
"""

import re

from .chat import LOCAL_PLATFORMS

# The check runs before every turn whose last reply could hold one of these; a slow or stopped
# server costs the Bot the note, never the turn.
CHECK_TIMEOUT_S = 3
MAY_NOT_SHOW = re.compile(r"::[a-z]+\{|MEDIA:|!\[|<[A-Za-z]|(?:`{3}|~{3})\s*view\b")

HEADING = (
    "Parts of your previous reply came out wrong in Novogent's chat, which you cannot see. Write "
    "them right from now on, and send one again in this reply only where the person still needs it:"
)


def last_reply(history) -> str:
    """The text of the Bot's latest reply in ``history``, before the message that starts this turn."""
    for message in reversed(list(history or ())):
        if not isinstance(message, dict) or message.get("role") != "assistant":
            continue
        content = message.get("content")
        if isinstance(content, list):
            content = "".join(
                part.get("text", "") for part in content if isinstance(part, dict)
            )
        if isinstance(content, str) and content.strip():
            return content
    return ""


def notes(text: str, root, profile: str, call) -> str | None:
    """The server's notes on ``text`` as one context block, or None when all of it came out right."""
    if not MAY_NOT_SHOW.search(text):
        return None
    answer = call(root, "check", profile, {"text": text}, route="replies", timeout=CHECK_TIMEOUT_S)
    found = answer.get("notes") if isinstance(answer, dict) and answer.get("ok") else None
    lines = [line for line in found or () if isinstance(line, str) and line]
    return "\n".join([HEADING, *(f"- {line}" for line in lines)]) if lines else None


def check(platform="", conversation_history=None, **_kwargs):
    """`pre_llm_call`: how the Bot's last reply in a Novogent chat came out, as context."""
    if str(platform or "").strip().lower() not in LOCAL_PLATFORMS:
        return None
    from . import company

    try:
        found = notes(
            last_reply(conversation_history), company._root(), company._profile(), company.call_server
        )
    except Exception:
        return None
    return {"context": found} if found else None
