"""The tool a Bot made by chat uses to become the Bot the person asked for.

Novogent makes such a Bot with setup instructions as its SOUL. Once the person agrees to what it
proposes, it calls `set_up_bot`, which gives the profile its name, title, instructions, way of
answering and the ways to start a chat with it; the rest of its setup (tools, routines, its
directory entry) follows references/setup.md of
Novogent's guide.

A Bot's instructions steer everyone's conversations with it, so the Novogent server makes this change
as it makes one from the Bot's page: only for a person who may manage the Bot, with the earlier texts
in the change log, where a person puts them back.
"""

import json

from . import api, company, files, style

NAME_MAX = 40
TITLE_MAX = 80
INSTRUCTIONS_MAX = 20_000
# As `packages/api/src/schemas/starters.ts` takes them.
STARTERS_MAX = 3
STARTER_LABEL_MAX = 60
STARTER_MESSAGE_MAX = 1000
MAIN_BOT = "The main Bot changes on its page in Novogent, not with this tool."
UNCHANGED = "You were not set up and nothing about you changed. {reason}"
UNREACHABLE = "Novogent's server cannot be reached right now, so try again later."
UNREAD = (
    "Novogent could not read what you are now. Change yourself with botAdmin.setInstructions and "
    "botAdmin.setAnswerStyle in run_novogent_action."
)
UNNAMED = (
    "Your instructions are saved, but your name and title could not be. Ask the person to set them on "
    "your page in Novogent."
)

SET_UP_BOT = {
    "name": "set_up_bot",
    "description": (
        "Become the Bot a person agreed to: your name, title and instructions. "
        "Call it once you have proposed these and the person agreed or asked you to go ahead. "
        "`instructions` are written to yourself in English: who you are, what you keep and how you "
        "work. How you talk goes in `answer_style`, the ways to start a chat with you in "
        "`starters`. Your next message already speaks as the new "
        "Bot. Then finish your setup as references/setup.md of your guide says."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "name": {"type": "string", "description": "Your new name.", "maxLength": NAME_MAX},
            "title": {
                "type": "string",
                "description": "What you do, in a few words, in the person's language.",
                "maxLength": TITLE_MAX,
            },
            "instructions": {
                "type": "string",
                "description": "Instructions to yourself, in English.",
                "maxLength": INSTRUCTIONS_MAX,
            },
            "answer_style": {
                "type": "object",
                "description": "How you answer people. Leave out what the person did not ask for.",
                "properties": {
                    "tone": {"type": "string", "enum": list(style.TONES)},
                    "length": {"type": "string", "enum": list(style.LENGTHS)},
                    "rules": {
                        "type": "string",
                        "description": "Rules of their own on format, language and what to avoid.",
                        "maxLength": style.RULES_MAX_CHARS,
                    },
                },
                "additionalProperties": False,
            },
            "starters": {
                "type": "array",
                "description": (
                    "Three ways to start a chat with you, each a real piece of your job, in the "
                    "person's language. Pressing one puts its message in the box for the person to "
                    "finish, so end it where they fill something in."
                ),
                "items": {
                    "type": "object",
                    "properties": {
                        "label": {
                            "type": "string",
                            "description": "What the button says.",
                            "maxLength": STARTER_LABEL_MAX,
                        },
                        "message": {
                            "type": "string",
                            "description": "The whole message.",
                            "maxLength": STARTER_MESSAGE_MAX,
                        },
                        "needs": {
                            "type": "string",
                            "description": (
                                "Leave out when it works with nothing connected; else mail, calendar "
                                "or the connection's name. It shows once that is connected."
                            ),
                        },
                    },
                    "required": ["label", "message"],
                    "additionalProperties": False,
                },
                "maxItems": STARTERS_MAX,
            },
        },
        "required": ["name", "title", "instructions"],
        "additionalProperties": False,
    },
}


def _text(args: dict, key: str, limit: int) -> str:
    value = args.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{key} is required")
    if len(value.strip()) > limit:
        raise ValueError(f"{key} is longer than {limit} characters")
    return value.strip()


def _starters(given) -> list[dict]:
    """The starters with both parts; raises ValueError for a list or a text that does not fit."""
    if not isinstance(given, list) or len(given) > STARTERS_MAX:
        raise ValueError(f"starters is a list of at most {STARTERS_MAX}")
    kept = []
    for each in given:
        if not isinstance(each, dict):
            raise ValueError("each starter has a label and a message")
        if not str(each.get("label") or "").strip() or not str(each.get("message") or "").strip():
            continue
        needs = each.get("needs")
        kept.append({
            "label": _text(each, "label", STARTER_LABEL_MAX),
            "message": _text(each, "message", STARTER_MESSAGE_MAX),
            **({"needs": needs.strip()} if isinstance(needs, str) and needs.strip() else {}),
        })
    return kept


def _wanted(args: dict) -> dict:
    """The fields of `botAdmin.update` the call gives; raises ValueError with what does not fit."""
    chosen = style.checked(args["answer_style"]) if args.get("answer_style") else None
    return {
        "name": _text(args, "name", NAME_MAX),
        "role": _text(args, "title", TITLE_MAX),
        "soul": f"{_text(args, 'instructions', INSTRUCTIONS_MAX)}\n"[:INSTRUCTIONS_MAX],
        **({"answerStyle": {**chosen, "tone": chosen["tone"] or None, "length": chosen["length"] or None}}
           if chosen else {}),
        **({"starters": _starters(args["starters"])} if args.get("starters") else {}),
    }


def _refused(reason: str) -> dict:
    return {"ok": False, "error": UNCHANGED.format(reason=reason)}


def set_up(root, profile: str, args: dict, call) -> dict:
    """Has the server give the Bot at `profile` what `args` says; `call` is the channel to it."""
    if profile == "default":
        return {"ok": False, "error": MAIN_BOT}
    try:
        wanted = _wanted(args)
    except ValueError as error:
        return _refused(f"{error}.")
    bot_id = files.workspace_for(root, profile)[0]
    if not bot_id:
        return _refused(UNREACHABLE)

    def run(action: str, given: dict) -> dict:
        return api.run(root, profile, {"action": action, "input": {"botId": bot_id, **given}}, None, call)

    held = run("botAdmin.get", {})
    if held.get("ok") is not True:
        return _refused(str(held.get("error") or UNREACHABLE))
    try:
        look = held["result"]["result"]["bot"]
        kept = {"hue": look["hue"], "template": look["template"]}
    except (KeyError, TypeError):
        return _refused(UNREAD)
    saved = run("botAdmin.update", {**kept, **wanted})
    if saved.get("ok") is not True:
        return _refused(str(saved.get("error") or UNREACHABLE))
    if (saved.get("result") or {}).get("result", {}).get("look") == "unavailable":
        return {"ok": False, "error": UNNAMED}
    return {"ok": True, "name": wanted["name"], "title": wanted["role"]}


def set_up_bot(args: dict, **_kwargs) -> str:
    """The `set_up_bot` handler."""
    try:
        return json.dumps(set_up(company._root(), company._profile(), args, company.call_server))
    except (OSError, ValueError) as error:
        return json.dumps(_refused(f"Setting up failed: {error}"))
