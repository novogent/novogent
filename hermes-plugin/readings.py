"""Which files of its skills a Bot read and no longer holds, told to it in the conversation.

A skill's detail is in its files, which a Bot opens with skill_view when its work calls for one. When
Hermes summarizes the conversation, such a text goes, and the marker Hermes leaves names the skill, not
the file (`_skill_pruned_marker` in `agent/context_compressor.py`), so a Bot would go on from what it
remembers. The note only names the file: the work it was read for may be over, and the Bot knows.
"""

from collections import OrderedDict

from . import notes

TAG = "novogent-readings"
TEXT = (
    "Earlier in this conversation you read these files of your skills, and their text went when the "
    "conversation was summarized: {files}. Before you go on with work one of them describes, open it "
    "again with skill_view, unless you did since; do not work from what you remember of it."
)

# The start of each file's result by session: it names the skill and the file, so no other text holds it.
_read: OrderedDict[str, OrderedDict[tuple[str, str], str]] = OrderedDict()
START_CHARS = 300
SESSIONS_KEPT = 256
FILES_KEPT = 8


def remember(tool_name="", args=None, result=None, status=None, session_id="", **_kwargs):
    """`post_tool_call`: keeps which file a skill_view call gave the Bot."""
    if tool_name != "skill_view" or status != "ok" or not session_id or not isinstance(args, dict):
        return
    name, path = args.get("name"), args.get("file_path")
    # Hermes answers a second read of a text the conversation still holds without the text.
    if not name or not path or not isinstance(result, str) or '"content_returned": false' in result:
        return
    files = _read.setdefault(str(session_id), OrderedDict())
    _read.move_to_end(str(session_id))
    files[(str(name), str(path))] = result[:START_CHARS]
    files.move_to_end((str(name), str(path)))
    while len(files) > FILES_KEPT:
        files.popitem(last=False)
    while len(_read) > SESSIONS_KEPT:
        _read.popitem(last=False)


def moved(session_id="", old_session_id="", **_kwargs):
    """`post_compaction`: a summary can give the conversation a new session."""
    if old_session_id and session_id and (files := _read.pop(str(old_session_id), None)):
        _read[str(session_id)] = files


def _holds(value, text: str) -> bool:
    """Whether a conversation, in any provider's shape, holds ``text``."""
    if isinstance(value, str):
        return text in value
    if isinstance(value, dict):
        return any(_holds(inner, text) for inner in value.values())
    return isinstance(value, (list, tuple)) and any(_holds(inner, text) for inner in value)


def _lost(session_id, rows) -> list[str]:
    files = _read.get(str(session_id)) or {}
    return [f"{path} of {name}" for (name, path), start in files.items() if not _holds(rows, start)]


def tell(session_id="", conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: the files a summary took out before this turn."""
    lost = _lost(session_id, conversation_history)
    if not lost:
        return None
    return notes.due(TAG, TEXT.format(files=", ".join(lost)), conversation_history, turn_id)


def watch(request=None, session_id="", turn_id="", **_kwargs):
    """`llm_request`, before `notes.keep`: the files a summary took out while the turn runs."""
    rows = notes.rows_of(request)
    lost = _lost(session_id, rows) if turn_id and rows else []
    told = notes.standing(turn_id, TAG)
    # A file the turn was told of stays in the note once it is read again: changing the message the
    # note is in would cost the provider's prompt cache.
    if any(file not in told for file in lost):
        notes.due(TAG, TEXT.format(files=", ".join(lost)), rows, turn_id)
