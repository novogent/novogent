"""A Bot's request for a secret: an API key, a token or a password only a person has.

Hermes asks for a secret only for an environment variable a skill declares, and saves it to the
profile's own file; it cannot hand one to an action of Novogent's apps. This tool forwards the
request to the Novogent server and returns at once. The chat shows a card where the call was made,
the person types the value on their own device, the server runs the named action with it under
that person's rights, and the Bot is told how it went in the same chat. The value never reaches
the Bot, its transcript, the model or memory.
"""

import json
from pathlib import Path

UNASKED = (
    "Novogent's server cannot be reached right now, so nobody was asked. Say in your reply that "
    "you could not ask yet, and do not ask for the value in the chat."
)

REQUEST_SECRET = {
    "name": "request_secret",
    "description": (
        "Ask a person for a secret (API key, token, password) on a card in this chat. "
        "Use it whenever a Novogent action needs a value find_novogent_action lists under "
        "`secrets`: a model account's key, a messaging app's token, the memory service's key, a "
        "password for the vault. Never ask for such a value in a message and never put one in an "
        "action's input: run_novogent_action refuses it. Name the action, the rest of its input "
        "and the secret fields; the person types them on their own device and the action runs "
        "with their rights, so you never see the value. It returns at once: end your turn, and "
        "you are told in this chat whether the action saved it, or why it refused."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "description": "The action that takes the secret, as find_novogent_action names it, such as accounts.addKey.",
                "maxLength": 100,
            },
            "input": {
                "type": "object",
                "description": (
                    "The rest of the action's input, following its schema, without the secret "
                    "fields. Leave a record listed as `<name>.*` under `secrets` out as well."
                ),
            },
            "fields": {
                "type": "array",
                "description": (
                    "The secret fields the person fills, by their path in the input as `secrets` "
                    "lists them, such as value or item.password; for a record listed as "
                    "`values.*`, the key it takes, such as values.DISCORD_BOT_TOKEN."
                ),
                "minItems": 1,
                "maxItems": 8,
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string", "maxLength": 200},
                        "label": {
                            "type": "string",
                            "description": "What to call the value on the card, in the person's language, such as the service's name and 'API key'.",
                            "maxLength": 80,
                        },
                    },
                    "required": ["name", "label"],
                    "additionalProperties": False,
                },
            },
            "reason": {
                "type": "string",
                "description": "One line in the person's language: what the value is for and where they find it.",
                "maxLength": 300,
            },
        },
        "required": ["action", "fields", "reason"],
        "additionalProperties": False,
    },
}


def ask(root: Path, profile: str, args: dict, session, call, unreachable: str) -> dict:
    """Sends the request from ``session``, whose turn names who asked; an unreachable server asks nobody."""
    answer = call(root, "request_secret", profile, args, session=session)
    if answer.get("ok") is not True and answer.get("error") == unreachable:
        return {"ok": False, "error": UNASKED}
    return answer


def request_secret(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company

    return json.dumps(
        ask(company._root(), company._profile(), args, session_id, company.call_server, company.UNREACHABLE)
    )
