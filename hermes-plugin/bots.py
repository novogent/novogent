"""The tool a Bot made by chat uses to become the Bot the person asked for.

Novogent makes such a Bot with setup instructions as its SOUL. Once the person agrees to what it
proposes, it calls `set_up_bot`, which gives the profile its name, title, instructions and way of
answering; the rest of its setup (tools, routines, its directory entry) follows references/setup.md of
Novogent's guide.
"""

import json
import os
import shutil
import subprocess
from pathlib import Path

from . import style

NAME_MAX = 40
TITLE_MAX = 80
INSTRUCTIONS_MAX = 20_000

SET_UP_BOT = {
    "name": "set_up_bot",
    "description": (
        "Become the Bot a person agreed to: your name, title and instructions. "
        "Call it once you have proposed these and the person agreed or asked you to go ahead. "
        "`instructions` are written to yourself in English: who you are, what you keep and how you "
        "work. How you talk goes in `answer_style`. Your next message already speaks as the new "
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


def set_up(home: Path, args: dict, refresh, keep_style) -> dict:
    """Writes the profile at `home`; `refresh(profile)` asks its sessions to rebuild their prompt and
    `keep_style(style)` saves how it answers in its configuration."""
    if home.parent.name != "profiles":
        return {"ok": False, "error": "The main Bot changes on its page in Novogent, not with this tool."}
    try:
        name = _text(args, "name", NAME_MAX)
        title = _text(args, "title", TITLE_MAX)
        instructions = _text(args, "instructions", INSTRUCTIONS_MAX)
        chosen = style.checked(args["answer_style"]) if args.get("answer_style") else None
    except ValueError as error:
        return {"ok": False, "error": str(error)}
    from hermes_cli.profiles import write_profile_meta

    if chosen:
        keep_style(chosen)
    (home / "SOUL.md").write_text(instructions + "\n", encoding="utf-8")
    write_profile_meta(home, display_name=name, description=title, description_auto=False)
    # The chat replays the prompt it stored at its start; the refresh makes its next turn the new Bot.
    refresh(home.name)
    return {"ok": True, "name": name, "title": title}


def _hermes() -> list[str]:
    import hermes_constants

    launcher = Path(hermes_constants.__file__).resolve().parent / ".hermes" / "bin" / "hermes"
    if launcher.is_file():
        return [str(launcher)]
    found = shutil.which("hermes")
    if found is None:
        raise RuntimeError("the hermes command is not installed")
    return [found]


def refresh_prompts(profile: str) -> None:
    """Hermes's own `sessions refresh-prompts`, the path it offers while the gateway runs."""
    subprocess.run(
        [*_hermes(), "-p", profile, "sessions", "refresh-prompts", "--json"],
        check=True,
        capture_output=True,
        timeout=60,
        env=dict(os.environ),
    )


def setting_up(keep_style):
    """The `set_up_bot` handler, which saves the Bot's way of answering with `keep_style`."""

    def set_up_bot(args: dict, **_kwargs) -> str:
        from hermes_constants import get_hermes_home

        try:
            return json.dumps(set_up(get_hermes_home(), args, refresh_prompts, keep_style))
        except (OSError, subprocess.SubprocessError, RuntimeError) as error:
            return json.dumps({"ok": False, "error": f"Setting up failed: {error}"})

    return set_up_bot
