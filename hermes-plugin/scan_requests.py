"""A Bot's request for a code a person scans with their phone: linking WhatsApp or Telegram.

Hermes shows such a code only on its own dashboard, which no person of a Novogent company sees, and
a code is a credential: whoever scans it first links their account. This tool forwards the request
to the Novogent server and returns at once. The chat shows a card where the call was made, the
person starts the link on their own device, which alone reads the code, and the server follows the
link and tells the Bot in the same chat how it ended. The code never reaches the Bot, its
transcript, the model or memory.
"""

import json
from pathlib import Path

UNASKED = (
    "Novogent's server cannot be reached right now, so nobody was asked. Say in your reply that "
    "you could not ask yet, and never put a code or a setup link in the chat."
)

REQUEST_SCAN = {
    "name": "request_scan",
    "description": (
        "Ask a person to scan a code with their phone on a card in this chat. Use it whenever "
        "setting up needs a person's phone: linking WhatsApp to a Bot (messaging.whatsAppStart) or "
        "making a Bot its own Telegram bot (messaging.telegramStart); run_novogent_action refuses "
        "these actions. Name the action and its input as "
        "find_novogent_action lists it; the person starts the link on their own device with their "
        "rights, so you never see the code. It returns at once: end your turn, and you are told "
        "in this chat whether the link was made, or why not."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["messaging.whatsAppStart", "messaging.telegramStart"],
            },
            "input": {
                "type": "object",
                "description": (
                    "The action's input, following its schema: botId, the Bot to link, and for "
                    "WhatsApp the mode (self: the person's own WhatsApp; spare: a number kept for "
                    "the Bot), for Telegram the name its bot gets."
                ),
            },
            "reason": {
                "type": "string",
                "description": "One line in the person's language: what the link is for.",
                "maxLength": 300,
            },
        },
        "required": ["action", "input", "reason"],
        "additionalProperties": False,
    },
}


def ask(root: Path, profile: str, args: dict, session, call, unreachable: str) -> dict:
    """Sends the request from ``session``, whose turn names who asked; an unreachable server asks nobody."""
    answer = call(root, "request_scan", profile, args, session=session)
    if answer.get("ok") is not True and answer.get("error") == unreachable:
        return {"ok": False, "error": UNASKED}
    return answer


def request_scan(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company

    return json.dumps(
        ask(company._root(), company._profile(), args, session_id, company.call_server, company.UNREACHABLE)
    )
