"""A Bot's offer of settings a person applies on one card.

The operating policy lets no Bot loosen what it leaves to a person, and a turn nobody started changes
nothing. So the Bot suggests, and the person applies, changes or declines from their own device. The
tool forwards the offer to the Novogent server and returns at once; the chat shows the card where the
call was made, and the Bot is told in the same chat what the person chose.
"""

import json

OFFER_SETTINGS = {
    "name": "offer_settings",
    "description": (
        "Offer a person settings on one card, each with your suggestion chosen. They "
        "change what they like and apply them all with one press, or decline. Use it when you "
        "suggest how you should answer, when you speak up, what a Bot may spend or whether messages "
        "to outsiders wait for a person, instead of describing the settings or asking one by one. "
        "It returns at once: end your turn, and you are told in this chat what they chose."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "settings": {
                "type": "array",
                "minItems": 1,
                "maxItems": 5,
                "description": (
                    "The settings, each once, with the value you suggest. answerLength: open (as "
                    "needed), short or detailed. answerTone: open (as instructed), warm, plain, "
                    "playful, thoughtful or direct. Both are your own. The rest hold for every Bot "
                    "and take an owner. advice, when Bots name a better way: asked, matters or "
                    "always. spendLimit: US dollars a Bot may spend on one decision without asking. "
                    "holdSends: true when a message to someone outside waits for a person."
                ),
                "items": {
                    "type": "object",
                    "properties": {
                        "setting": {
                            "type": "string",
                            "enum": ["answerLength", "answerTone", "advice", "spendLimit", "holdSends"],
                        },
                        "value": {"type": ["string", "number", "boolean"]},
                    },
                    "required": ["setting", "value"],
                    "additionalProperties": False,
                },
            },
            "reason": {
                "type": "string",
                "description": "One line in the person's language: why these suit them.",
                "maxLength": 300,
            },
        },
        "required": ["settings", "reason"],
        "additionalProperties": False,
    },
}


def offer_settings(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company

    return json.dumps(
        company.call_server(
            company._root(), "offer_settings", company._profile(), args, session=session_id
        )
    )
