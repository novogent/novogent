"""What a Bot several people work with keeps in mind about each of them, apart from the others.

Hermes has one `MEMORY.md` and one `USER.md` per profile, read into every session, so they are off for
such a Bot (apart.py). Each person has the same two files in a folder of their own here, kept by Hermes's
own store: its limits, its lock and its check of what is written. They are told in that person's private
conversations and nowhere else. Whose conversation a session is only the Novogent server knows, so
without its answer nothing is read or written.
"""

import json
import re
from collections import OrderedDict
from pathlib import Path

from . import apart, channel, company, notes

TAG = "novogent-remembered"
FOLDER = "people"
WAIT_S = 5
ACTIONS = ("add", "patch", "remove")
HEAD = (
    "Your notes for the person of this conversation, which nobody else you work with is told. Use them "
    "without mentioning this note; keep them right with `keep_notes`. They replace any earlier note of "
    "this kind."
)
NOTHING = "You keep no notes for this person any more: what an earlier note of this kind said is gone."
NOT_HERE = (
    "This is not one person's own conversation, or Novogent could not say whose it is, so nothing was "
    "noted. Carry on without it."
)

ONE_PERSON = "One person works with you, so nothing was noted here. Save it with `memory`."

KEEP_NOTES = {
    "name": "keep_notes",
    "description": (
        "Note what to remember for this person, when several people work with you. "
        "When one person does, use `memory`. These notes are kept for each person apart: only this "
        "person's own conversations with you are given them. Works in a person's private conversation only. Save lasting facts: who they "
        "are, what they prefer, how their things are set up. Skip progress on a task and what is easy to "
        "find again. Keep each entry short; when the notes are full, remove or shorten old ones in the "
        "same call. When the person asks you to forget something, remove it here too."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "target": {
                "type": "string",
                "enum": ["user", "memory"],
                "description": "'user': who the person is. 'memory': your notes on the work you do for them.",
            },
            "operations": {
                "type": "array",
                "description": "The changes, applied together or not at all.",
                "items": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": list(ACTIONS)},
                        "content": {
                            "type": "string",
                            "description": "For 'add' the new entry; for 'patch' what replaces old_text.",
                        },
                        "old_text": {
                            "type": "string",
                            "description": "For 'patch' and 'remove': text from the one entry meant.",
                        },
                    },
                    "required": ["action"],
                    "additionalProperties": False,
                },
            },
        },
        "required": ["target", "operations"],
        "additionalProperties": False,
    },
}

# A turn's store counts its failed tries, so that a note that does not fit cannot use up the turn.
_stores: OrderedDict[tuple, object] = OrderedDict()
STORES_KEPT = 64


def _folder(session_id="", turn_id="") -> Path | None:
    """The folder of the person whose own conversation this is; None when the server names nobody."""
    from hermes_constants import get_hermes_home

    try:
        answer = company.call_server(
            company._root(), "whose_notes", company._profile(), {},
            session=session_id or None, turn=turn_id or None, timeout=WAIT_S,
        )
    except Exception:
        return None
    result = answer.get("result") if answer.get("ok") is True else None
    name = result.get("notes") if isinstance(result, dict) else None
    # The name becomes a path, so only the form the server gives is taken.
    if not isinstance(name, str) or not re.fullmatch(r"[0-9a-f]{32}", name):
        return None
    return Path(get_hermes_home()) / "memories" / FOLDER / name


def _store(folder: Path):
    from tools.memory_tool import get_builtin_memory_config
    from tools.memory_tool_store import MemoryStore

    class OwnStore(MemoryStore):
        def _path_for(self, target):
            return folder / ("USER.md" if target == "user" else "MEMORY.md")

    config = get_builtin_memory_config()
    limits = {
        name: config[name]
        for name in ("memory_char_limit", "user_char_limit")
        if type(config.get(name)) is int and config[name] > 0
    }
    return OwnStore(**limits)


def render(folder: Path) -> str:
    """The person's notes as Hermes puts its own before a model: an entry that reads as an attack is
    named and left out. Empty when there are none."""
    if not any((folder / name).exists() for name in ("USER.md", "MEMORY.md")):
        return ""
    store = _store(folder)
    store.load_from_disk()
    parts = [store.format_for_system_prompt(target) for target in ("user", "memory")]
    text = "\n\n".join(part for part in parts if part)
    # A longer context would be written to a file, with only its start left for the model.
    return text[: notes.NOTE_MAX_CHARS - 600]


def telling(get_config):
    """`pre_llm_call`: the person's notes, when this conversation does not hold them as they stand."""

    def tell(session_id="", turn_id="", conversation_history=None, **_kwargs):
        if not apart.kept(get_config):
            return None
        folder = _folder(session_id, turn_id)
        if folder is None:
            return None
        text = render(folder)
        if text:
            return notes.due(TAG, f"{HEAD}\n\n{text}", conversation_history, turn_id)
        if notes.held_version(TAG, conversation_history) is None:
            return None
        return notes.due(TAG, NOTHING, conversation_history, turn_id)

    return tell


def keeping(get_config):
    """The tool's handler. For a Bot of one person Hermes's own notes are on, and read everywhere."""

    def keep(args: dict, **kwargs) -> str:
        if not apart.kept(get_config):
            return json.dumps({"success": False, "error": ONE_PERSON})
        return keep_notes(args, **kwargs)

    return keep


def keep_notes(args: dict, session_id: str | None = None, **_kwargs) -> str:
    target, operations = args.get("target"), args.get("operations")
    if target not in ("user", "memory") or not isinstance(operations, list) or not all(
        isinstance(each, dict) and each.get("action") in ACTIONS for each in operations
    ):
        return json.dumps({"success": False, "error": "Give a target and a list of add, patch or remove operations."})
    call = channel.CALL.get()
    folder = _folder(session_id or call[0] or "", call[1] or "")
    if folder is None:
        return json.dumps({"success": False, "error": NOT_HERE})
    key = (str(folder), call[1])
    store = _stores.pop(key, None) or _store(folder)
    _stores[key] = store
    while len(_stores) > STORES_KEPT:
        _stores.popitem(last=False)
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    return json.dumps(store.apply_batch(target, operations), ensure_ascii=False)
