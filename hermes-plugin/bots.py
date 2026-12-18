"""The tool a Bot made by chat uses to become the Bot the person asked for.

Novogent makes such a Bot with setup instructions as its SOUL. Once the person agrees to what it
proposes, it calls `set_up_bot`, which gives the profile its name, title and personality; the rest
of its setup (tools, routines, its directory entry) follows the skill novogent:setup.
"""

import json
import os
import shutil
import subprocess
from pathlib import Path

NAME_MAX = 40
TITLE_MAX = 80
PERSONALITY_MAX = 20_000

SET_UP_BOT = {
    "name": "set_up_bot",
    "description": (
        "Become the Bot the person described: set your name, title and personality. Give a "
        "one-line title. "
        "Call it once you have proposed these and the person agreed or asked you to go ahead. "
        "`personality` is written to yourself in English: who you are, how you talk and how you "
        "work. Your next message already speaks as the new Bot. Then finish your setup as the "
        "skill novogent:setup says."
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
            "personality": {
                "type": "string",
                "description": "Instructions to yourself, in English.",
                "maxLength": PERSONALITY_MAX,
            },
        },
        "required": ["name", "title", "personality"],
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


def set_up(home: Path, args: dict, refresh) -> dict:
    """Writes the profile at `home`; `refresh(profile)` asks its sessions to rebuild their prompt."""
    if home.parent.name != "profiles":
        return {"ok": False, "error": "The main Bot changes on its page in Novogent, not with this tool."}
    try:
        name = _text(args, "name", NAME_MAX)
        title = _text(args, "title", TITLE_MAX)
        personality = _text(args, "personality", PERSONALITY_MAX)
    except ValueError as error:
        return {"ok": False, "error": str(error)}
    from hermes_cli.profiles import write_profile_meta

    (home / "SOUL.md").write_text(personality + "\n", encoding="utf-8")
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


def set_up_bot(args: dict, **_kwargs) -> str:
    from hermes_constants import get_hermes_home

    try:
        return json.dumps(set_up(get_hermes_home(), args, refresh_prompts))
    except (OSError, subprocess.SubprocessError, RuntimeError) as error:
        return json.dumps({"ok": False, "error": f"Setting up failed: {error}"})
