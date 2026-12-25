"""Links, email addresses and numbers a Bot sends without having read them, held once.

While the operating policy says so (`novogent/check-sends.json`, written by the Novogent server), the
`llm_request` middleware notes what each conversation holds: tools' and helpers' answers, the person's
words and the company's facts, never what the Bot wrote itself. A send, or a document a connection
shares, that names something else is held once with the names, so the Bot looks again or removes them;
the next call goes on. Only hashes are kept, in this process, and a conversation whose earlier part is
gone before it was noted is not checked.
"""

import html
import json
import re
from collections import OrderedDict
from pathlib import Path
from urllib.parse import unquote

from . import notes, sends

CHECK_FILE = "check-sends.json"

# The words `packages/hermes/src/events.ts` knows a held step by; no text that holds them is a source.
MARK = "[Novogent check]"
MESSAGE = (
    MARK + " Not sent yet. Nothing you read in this conversation holds: {items}. Look each one up again, "
    "or correct or remove it. Then make the call again: it is not held for these a second time."
)

LINK = re.compile(r"(?:https?://|(?<![\w@./-])www\.)[^\s\\\"'<>()\[\]{}|*`’‘“”«»]{1,2000}", re.I)
EMAIL = re.compile(r"[\w.+-]{1,64}@(?:[\w-]{1,63}\.){1,8}[^\W\d_]{2,24}")
# An address written without its scheme says a host too, as an email address does.
HOST = re.compile(r"(?<![\w.-])(?:[\w-]{1,63}\.){1,8}[^\W\d_]{2,24}(?:/[^\s\\\"'<>()\[\]{}|*`’‘“”«»]{0,500})?")
NUMBER = re.compile(r"\d{3,}")
ID = re.compile(r"(?<![\w-])[A-Z]{1,6}-?(\d{3,})\b|(?<![&\w])#(\d{3,})\b")
COLOUR = re.compile(r"(?:colou?r|background|border|fill|stroke|shadow)[\w-]*\s*[:=][^;]*$", re.I)
OWN_ADDRESS = re.compile(r"--from[= ]\s*\S+")

# Who a message is from is a setting of the account, not something the Bot cites.
OWN = frozenset({"from", "sender", "fromemail", "fromaddress", "account"})
# What a web page's own markup names.
MARKUP = ("www.w3.org", "w3.org", "schemas.microsoft.com")
SHARES = frozenset({"share", "publish"})

SESSIONS_KEPT = 64
ITEMS_KEPT = 200_000
NAMED = 8


class _Conversation:
    """What one conversation holds, as hashes, and what its sends were held for."""

    def __init__(self):
        self.whole = True
        self.texts: set[int] = set()
        self.items: set[int] = set()
        # Held since the last request: the Bot has not been told of these yet.
        self.held: set[int] = set()
        self.told: set[int] = set()


_conversations: OrderedDict[str, _Conversation] = OrderedDict()


def on(root: Path) -> bool:
    """Whether the policy has sends checked; a file that is missing or broken checks none."""
    try:
        stored = json.loads((root / "novogent" / CHECK_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return isinstance(stored, dict) and stored.get("check") is True


def _address(raw: str) -> tuple[str, str]:
    """A link as (host, host and path), alike however it is written."""
    text = re.sub(r"^https?://", "", unquote(raw), flags=re.I)
    text = re.split(r"[?#]", text, maxsplit=1)[0].rstrip(".,;:!?_/")
    host, slash, path = text.partition("/")
    host = host.lower().removeprefix("www.")
    return host, f"{host}{slash}{path}"


def _plain(text: str) -> str:
    return html.unescape(text.replace("\\/", "/"))


def _read(text: str) -> str:
    """A source's words. A tool answers in JSON, whose escapes would run into the word after them."""
    text = re.sub(r"\\+u([0-9a-fA-F]{4})", lambda found: chr(int(found.group(1), 16)), text)
    return _plain(re.sub(r"\\+[nrtbf]", " ", text))


def _strings(value) -> list[str]:
    if isinstance(value, str):
        # An encoded picture or file has no words to read.
        return [] if len(value) > 4_000 and not re.search(r"\s", value[:4_000]) else [value]
    if isinstance(value, dict):
        return [text for inner in value.values() for text in _strings(inner)]
    if isinstance(value, (list, tuple)):
        return [text for inner in value for text in _strings(inner)]
    return []


def _own_words(row) -> bool:
    """Whether the Bot wrote the row: its replies, its thoughts and its calls, in any provider's shape."""
    return isinstance(row, dict) and (
        row.get("role") == "assistant"
        or row.get("type") in ("function_call", "custom_tool_call", "reasoning")
    )


def _summarized(rows) -> bool:
    """Whether a summary already stands for a part of the conversation."""
    try:
        from agent.context_compressor import _PRUNED_TOOL_PLACEHOLDER, _SUMMARY_END_MARKER
    except ImportError:
        return True
    marks = (_SUMMARY_END_MARKER, _PRUNED_TOOL_PLACEHOLDER)
    return any(mark in text for text in _strings(rows) for mark in marks)


def _note(kept: _Conversation, text: str) -> None:
    if hash(text) in kept.texts or MARK in text:
        return
    kept.texts.add(hash(text))
    plain = _read(text)
    found = {email.lower() for email in EMAIL.findall(plain)}
    for link in (*LINK.findall(plain), *HOST.findall(plain)):
        found.update(_address(link))
    found.update(email.rpartition("@")[2] for email in tuple(found) if "@" in email)
    found.update(NUMBER.findall(plain))
    kept.items.update(map(hash, found))
    if len(kept.items) > ITEMS_KEPT:
        kept.whole = False


def watch(request=None, session_id="", **_kwargs):
    """`llm_request`: notes what the conversation holds before the model reads it."""
    from . import company

    session, rows = str(session_id or ""), notes.rows_of(request)
    if not session or rows is None:
        return
    if not on(company._root()):
        _conversations.pop(session, None)
        return
    kept = _conversations.get(session)
    if kept is None:
        kept = _conversations[session] = _Conversation()
        kept.whole = not _summarized(rows)
    _conversations.move_to_end(session)
    while len(_conversations) > SESSIONS_KEPT:
        _conversations.popitem(last=False)
    kept.told |= kept.held
    kept.held = set()
    if not kept.whole:
        return
    said = [request.get("system"), request.get("instructions"), *(row for row in rows if not _own_words(row))]
    for text in _strings(said):
        _note(kept, text)


def moved(session_id="", old_session_id="", **_kwargs):
    """`post_compaction`: a summary can give the conversation a new session."""
    if old_session_id and session_id and (kept := _conversations.pop(str(old_session_id), None)):
        _conversations[str(session_id)] = kept


def _written(args: dict) -> list[str]:
    """The texts of a call, without the ones that only say who sends it."""
    texts = _strings(
        [value for key, value in args.items() if re.sub(r"[^a-z]", "", str(key).lower()) not in OWN]
    )
    return [_plain(OWN_ADDRESS.sub(" ", text)) for text in texts]


def unread(kept: _Conversation, args: dict) -> dict[str, int]:
    """What the call names that the conversation does not hold, as written, with its hash."""
    missing: dict[str, int] = {}
    for text in _written(args):
        for email in EMAIL.findall(text):
            if hash(email.lower()) not in kept.items:
                missing[email] = hash(email.lower())
        for link in LINK.findall(text):
            host, address = _address(link)
            if host and host not in MARKUP and hash(address) not in kept.items:
                missing[link.rstrip(".,;:!?")] = hash(address)
        # A number inside a link or an address was compared with it.
        rest = EMAIL.sub(" ", LINK.sub(" ", text))
        for found in ID.finditer(rest):
            number = found.group(1) or found.group(2)
            if found.group(2) and COLOUR.search(rest[max(0, found.start() - 60) : found.start()]):
                continue
            if hash(number) not in kept.items:
                missing[found.group(0)] = hash(number)
    return missing


def held(root: Path, args: dict, session_id: str) -> dict | None:
    """The block of a call that names something unread, or None for one that goes on."""
    kept = _conversations.get(str(session_id or ""))
    if kept is None or not kept.whole or not on(root):
        return None
    missing = {name: key for name, key in unread(kept, args).items() if key not in kept.told}
    if not missing:
        return None
    kept.held.update(missing.values())
    names = list(missing)
    items = ", ".join(names[:NAMED]) + (f" and {len(names) - NAMED} more" if len(names) > NAMED else "")
    return {"action": "block", "message": MESSAGE.format(items=items)}


def shares(tool_name: str) -> bool:
    """Whether a connection's tool shares or publishes something, by the words of its name."""
    if not tool_name.startswith(sends.CONNECTED):
        return False
    words = sends.words_of(tool_name)
    return any(word in SHARES for word in words) and not any(word in sends.KEEPS for word in words)


def gate(tool_name="", args=None, session_id="", **_kwargs):
    """`pre_tool_call` of a shared document; `sends.gate` asks `held` for a send, before its draft."""
    from . import company, trial

    if not isinstance(args, dict) or not shares(tool_name) or sends.is_send(tool_name, args) or trial.on():
        return None
    return held(company._root(), args, session_id)
