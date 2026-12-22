"""What a Bot may use in a conversation when an owner turned parts of it off (ADR-029).

A Bot's computer, its signed-in accounts and the working folder are the same for everyone who works
with it. The Novogent server writes the owner's choice to the profile's config
(`packages/hermes/src/reach.ts`) and confirms it before a turn starts. Routines and board cards keep
all three, because someone with the right to give the Bot work set what they do.
"""

import os
from pathlib import Path

from . import turns
from .sends import CONNECTED

KEY = "chat_reach"

# A command, a script and the browser read any file and use any sign-in of the machine, so each needs
# all three. The names are those of Hermes's `terminal`, `browser` and `computer_use` toolsets.
COMPUTER = frozenset({
    "terminal", "process_manage", "execute_code", "computer_use",
    "browser_exec", "browser_cdp", "browser_dialog", "browser_vault",
})
ACCOUNTS = frozenset({"manage_connections"})
FILES = frozenset({"read_file", "write_file", "patch", "search_files", "kanban_attach"})
# These read a picture or a video from a web address or a file.
PICTURES = {"vision_analyze": "image_url", "video_analyze": "video_url"}
# Where Hermes keeps what a person sent and what a tool made; the rest is the working folder's.
CACHES = ("cache", "image_cache", "audio_cache", "video_cache", "document_cache",
          "browser_screenshots", "images", "attachments")
STAGED = (".hermes", "attachments")

NEEDS = {"computer": ("computer", "accounts", "files"), "accounts": ("accounts",), "files": ("files",)}
WORDS = {"computer": "your computer", "accounts": "your signed-in accounts", "files": "the working folder"}
OFF = (
    "An owner turned off {what} in conversations, so this did not run and no other way to it is "
    "allowed. Do what you can without it, and tell the person which part you could not do. Someone "
    "who may give you work can set it as a routine or a card."
)


def _home() -> Path:
    from hermes_constants import get_hermes_home

    return Path(get_hermes_home())


def _in_folder(source) -> bool:
    """Whether a picture's address names a file outside what this conversation was sent or made."""
    if not isinstance(source, str) or source.startswith(("https://", "http://", "data:")):
        return False
    path = Path(source.removeprefix("file://")).expanduser()
    if not path.is_absolute():
        return path.parts[:2] != STAGED or ".." in path.parts
    path = path.resolve()
    home = _home().resolve()
    if any(path.is_relative_to(home / name) for name in CACHES):
        return False
    return not any(pair == STAGED for pair in zip(path.parts, path.parts[1:]))


def uses(tool_name: str, args) -> str | None:
    if tool_name in COMPUTER:
        return "computer"
    if tool_name in ACCOUNTS or tool_name.startswith(CONNECTED):
        return "accounts"
    if tool_name in FILES:
        return "files"
    if tool_name in PICTURES and _in_folder((args or {}).get(PICTURES[tool_name])):
        return "files"
    return None


def gate(get_config):
    """Hermes's `pre_tool_call`; a choice that cannot be read counts as everything turned off."""

    def check(tool_name="", args=None, **_kwargs):
        try:
            part = uses(tool_name, args)
        except Exception:
            part = "files"
        # A card's helper has no run of its own, but its whole process works on the card.
        if part is None or os.environ.get("HERMES_KANBAN_TASK") or turns.current_run():
            return None
        try:
            reach = get_config(KEY)
            if reach is None:
                return None
            off = [each for each in NEEDS[part] if reach.get(each) is not True]
        except Exception:
            off = [part]
        if not off:
            return None
        return {"action": "block", "message": OFF.format(what=" and ".join(WORDS[each] for each in off))}

    return check
