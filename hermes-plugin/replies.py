"""How a Bot's reply comes out in Novogent's chat: checked before it is sent, told after it was.

A Bot never sees its reply drawn, so a widget line the chat cannot read, a page whose file it
cannot serve, a `MEDIA:` line naming a missing file, raw HTML, a picture from the web or a page
with unreadable text fails silently and repeats. Hermes has no check for what a client draws
(rung 3). The Novogent server reads a reply with the same parser and file rules the chat uses. For
`check_reply`, which a Bot calls before it sends one, an open Novogent app of the person whose
message started the turn also draws its pages at a phone's width in both themes; after it was sent,
the `pre_llm_call` hook brings what people's screens measured into the next turn. A Mermaid diagram
that does not parse is not reported.
"""

import json
import re

from .chat import read_in_novogent

CHECK_REPLY = {
    "name": "check_reply",
    "description": (
        "Check a reply's pages, views, widgets and files before you send it. Call it with the reply "
        "as you will send it whenever it holds a ::preview page or a view you made or changed, or a "
        "widget card you have not written before. It names what would not show, and the open Novogent "
        "app of the person you are answering draws each page as a phone does, in light and dark, and "
        "measures it: content wider than the card, text at its edge, text too pale to read, icons "
        "that do not exist. Correct what it names, check again, then send the reply. A check sends "
        "nothing."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "reply": {
                "type": "string",
                "description": "The reply's whole text, with its ::preview, ```view, widget and MEDIA: lines.",
                "minLength": 1,
                "maxLength": 100000,
            },
        },
        "required": ["reply"],
        "additionalProperties": False,
    },
}

# The server waits for an app to draw the pages (`PageProofs` in packages/api) for less than this.
DRAW_TIMEOUT_S = 40


def checked(root, profile: str, reply: str, session_id: str | None, call) -> dict:
    """The server's answer on ``reply`` before it is sent: what to correct, and which pages it drew.
    The session tells the server whose message started the turn, as only their app draws a page."""
    answer = call(
        root,
        "check",
        profile,
        {"text": reply, "draw": True},
        route="replies",
        session=session_id,
        timeout=DRAW_TIMEOUT_S,
    )
    if not isinstance(answer, dict) or answer.get("ok") is not True:
        return answer if isinstance(answer, dict) else {"ok": False, "error": "No answer."}
    return {
        "ok": True,
        "correct": answer.get("notes") or [],
        **({"pages": answer["pages"]} if answer.get("pages") else {}),
    }


def check_reply(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company

    reply = str(args.get("reply") or "")
    return json.dumps(
        checked(company._root(), company._profile(), reply, session_id, company.call_server),
        ensure_ascii=False,
    )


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
    if not read_in_novogent(platform):
        return None
    from . import company

    try:
        found = notes(
            last_reply(conversation_history), company._root(), company._profile(), company.call_server
        )
    except Exception:
        return None
    return {"context": found} if found else None
