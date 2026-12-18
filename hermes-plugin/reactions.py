"""A Bot's emoji reaction on a person's message, and the person's reactions told to the Bot.

Hermes keeps one reaction per author on a stored message (`message.react` for the person, its
`react_to_message` tool for the agent) and announces the person's new ones to the model. The tool
rides only in its desktop app's `desktop_ui` toolset and the announcement only in that app's own
gateway, so a session Novogent opens has neither: rung 3 until Hermes offers both to every local
session. Both run on Hermes's own code; this module only decides where.
"""

import json

from .chat import LOCAL_PLATFORMS

REACT_WITH_EMOJI = {
    "name": "react_with_emoji",
    "description": (
        "React to a person's message with one emoji, as a person would in a chat. "
        "Use it now and then, when a reaction says what you feel: something funny, thanks, a plan "
        "you agree with. Then do what the message needs; when the reaction says it all, it can be "
        "your whole answer. Never mention or explain the reaction. It goes on the person's latest "
        "message unless messages_back names an earlier one. You have one reaction per message: "
        "another emoji replaces yours and an empty one takes it off. It shows only in Novogent's "
        "chat, not on a messaging platform."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "emoji": {
                "type": "string",
                "description": "The one emoji to react with; an empty string takes yours off.",
            },
            "messages_back": {
                "type": "integer",
                "description": (
                    "Optional. React to an earlier message of the person: 1 is the one before "
                    "the latest, 2 the one before that."
                ),
            },
        },
        "required": ["emoji"],
    },
}

# Hermes's own cut for the quoted message in a reaction note.
SNIPPET_CHARS = 120


def react_with_emoji(args, **_kwargs) -> str:
    """Puts the Bot's reaction on a person's message through Hermes's own tool."""
    from gateway.session_context import session_is_messaging_surface

    if session_is_messaging_surface():
        return json.dumps(
            {
                "ok": False,
                "error": "Reactions show only in Novogent's chat; use the platform's own way here.",
            }
        )
    from tools.react_to_message_tool import react_to_message_tool

    return react_to_message_tool(
        emoji=str(args.get("emoji") or ""), messages_back=args.get("messages_back")
    )


def _take_unseen(session_id: str):
    """The person's reactions the Bot was not told of yet, marked as told in the same write."""
    from persistence_assembly import open_persistence, profile_scope

    persistence = open_persistence(profile_scope(), eager=True)
    try:
        return persistence.messages.take_unseen_reactions(session_id, author="user")
    finally:
        persistence.close()


def note(entry) -> str:
    """One reaction as the Bot reads it, in Hermes's own words for it."""
    snippet = (entry.text or "").strip().replace("\n", " ")
    if len(snippet) > SNIPPET_CHARS:
        snippet = snippet[:SNIPPET_CHARS] + "…"
    whose = "their own" if entry.role == "user" else "your"
    emoji = entry.emoji or ""
    if snippet:
        return f'[The user reacted {emoji} to {whose} message: "{snippet}"]'
    return f"[The user reacted {emoji} to {whose} earlier message]"


def announce(session_id="", platform="", **_kwargs):
    """`pre_llm_call`: the reactions the person gave since the Bot's last turn, as context."""
    if not session_id or str(platform or "").strip().lower() not in LOCAL_PLATFORMS:
        return None
    try:
        pending = _take_unseen(str(session_id))
    except Exception:
        # A store that cannot be read costs the Bot the note, never the turn.
        return None
    lines = [note(entry) for entry in pending or ()]
    return {"context": "\n".join(lines)} if lines else None
