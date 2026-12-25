"""Held sends: while the company's operating policy holds them, a Bot's message to someone outside
the company waits as a draft that a person sends or cancels in Novogent. While it does not, only a
message whose words somebody outside may have written waits; the server knows which work that is.

The Novogent server writes `novogent/held-sends.json` with the policy. This `pre_tool_call` hook
blocks a send while it holds, after the server records it as a draft; the person's Send makes the
server let exactly that call (the same tool and arguments) through once when the Bot makes it again.
A person may also allow the Bot to send that way from now on. The server records every call it lets
through.
"""

import hashlib
import json
import re
from pathlib import Path

HOLD_FILE = "held-sends.json"

# Hermes's own tools that reach someone outside the company, with the actions that send where a tool
# also does other things. Hermes registers no agent-callable send_message (gateway/outbound/send.py).
SENDERS: dict[str, frozenset[str] | None] = {
    "a2a_call": None,
    "a2a_orchestrate": None,
    "discord": frozenset({"create_thread"}),
    "discord_admin": frozenset({"create_thread"}),
}

# A connection's tool (MCP or a connector) does not say whether it sends, so its name decides.
CONNECTED = ("mcp__", "connectors__")
SENDS = frozenset({"send", "sends", "resend", "broadcast"})
# These also name things ("list_posts"), so a word of KEEPS beside one makes the call no send.
POSTS = frozenset({"reply", "forward", "invite", "post", "tweet", "retweet", "repost"})
MAKES = frozenset({"create", "add", "new", "make", "write", "submit", "schedule"})
MESSAGES = frozenset({"message", "email", "mail", "sms", "dm", "invitation"})
KEEPS = frozenset(
    "get list search find read fetch view show check count query lookup download export watch "
    "draft template label filter signature delete remove cancel archive unsend mark trash".split()
)
RECIPIENTS = frozenset(
    "to cc bcc recipient recipients recipientemail recipientemails toemail tonumber phonenumber".split()
)
GUESTS = frozenset({"attendees", "attendeeemails", "invitees", "guests"})

# The commands Hermes's own email, message and call skills send with. Any other command, script or
# browser step goes out unseen, which the policy tells the Bots and the policy screen the people.
# Each kind has a name, because a person may allow a Bot one kind from now on, never any command.
COMMANDS = {
    "himalaya": re.compile(
        r"\bhimalaya\b[^|;&\n]*\b(?:(?:message|template)\s+send|message\s+(?:write|reply|forward))\b"
    ),
    "gmail": re.compile(r"\bgmail\s+(?:send|reply)\s+[^|;&\s]"),
    "calendar": re.compile(r"\bcalendar\s+create\b[^|;&\n]*--attendees\b"),
    "xurl-post": re.compile(r"\bxurl\b[^|;&\n]*\s(?:post|reply|quote|repost)\s"),
    "xurl-dm": re.compile(r"\bxurl\b[^|;&\n]*\sdm\s"),
    "imsg": re.compile(r"\bimsg\s+send\b"),
    "hermes-send": re.compile(r"\bhermes\b[^|;&\n]*\ssend\s[^|;&\n]*--to\b"),
    "sms": re.compile(
        r"\btelephony\.py\b[^|;&\n]*\stwilio-send-sms\s|\stwilio-send-sms\s+[\"'+\d]"
    ),
    "call": re.compile(
        r"\btelephony\.py\b[^|;&\n]*\s(?:twilio-call|ai-call)\s|\s(?:twilio-call|ai-call)\s+[\"'+\d]"
    ),
}

UNRECORDED = (
    "The company holds messages to people outside it until a person sends them, and this draft "
    "could not be recorded, so it was not sent: {error} Try again later."
)


def _named(args: dict, names: frozenset[str]) -> bool:
    """Whether the call fills one of these arguments, however the tool spells it."""
    return any(value and re.sub(r"[^a-z]", "", str(key).lower()) in names for key, value in args.items())


def words_of(tool_name: str) -> list[str]:
    """The words a connection's tool is named with, without the connection's own name."""
    spaced = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", tool_name.split("__", 2)[-1])
    return [word for word in re.split(r"[^a-z0-9]+", spaced.lower()) if word]


def _connection_sends(tool_name: str, args: dict) -> bool:
    """Whether a connection's tool sends: by the words of its name, then by whom the call names."""
    words = words_of(tool_name)
    send = next((at for at, word in enumerate(words) if word in SENDS), None)
    kept = next((at for at, word in enumerate(words) if word in KEEPS), None)
    if send is not None and (kept is None or send < kept):
        return True
    if kept is not None:
        return False
    if any(word in POSTS for word in words) or _named(args, GUESTS):
        return True
    about = any(word in MESSAGES for word in words)
    return about and (any(word in MAKES for word in words) or _named(args, RECIPIENTS))


def command_kinds(tool_name: str, args: dict) -> list[str]:
    """Every kind of sending command a terminal call holds; a command may chain several."""
    command = args.get("command")
    if tool_name != "terminal" or not isinstance(command, str):
        return []
    return [kind for kind, pattern in COMMANDS.items() if pattern.search(command)]


def is_send(tool_name: str, args: dict) -> bool:
    """Whether the call reaches someone outside the company."""
    if tool_name == "terminal":
        return bool(command_kinds(tool_name, args))
    if tool_name.startswith(CONNECTED):
        return _connection_sends(tool_name, args)
    if tool_name not in SENDERS:
        return False
    actions = SENDERS[tool_name]
    return actions is None or args.get("action") in actions


def holds(root: Path) -> bool | None:
    """Whether the policy holds sends; None for a Hermes with no file, which belongs to no company
    yet. A file that cannot be read holds, since a send cannot be taken back."""
    try:
        stored = json.loads((root / "novogent" / HOLD_FILE).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError):
        return True
    return not (isinstance(stored, dict) and stored.get("hold") is False)


def digest(tool_name: str, args: dict) -> str:
    """The call's fingerprint: the draft a person sends lets only this exact call through."""
    text = json.dumps(
        {"tool": tool_name, "args": args}, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    )
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def check(
    root: Path, profile: str, tool_name: str, args: dict, call,
    *, session: str | None = None, turn: str | None = None, run: dict | None = None,
    call_id: str | None = None,
) -> dict | None:
    """The hook's verdict: nothing for a call that goes out, a block for one that waits. The turn
    and its run tell the server who stands behind it, which a way allowed from now on needs."""
    if not is_send(tool_name, args):
        return None
    holding = holds(root)
    if holding is None:
        return None
    held = {"tool": tool_name, "args": args, "digest": digest(tool_name, args)}
    kinds = command_kinds(tool_name, args)
    if kinds:
        held["kinds"] = kinds
    if call_id:
        held["call"] = call_id
    answer = call(root, "hold_send", profile, held, session=session, turn=turn, run=run)
    result = answer.get("result") if answer.get("ok") is True else None
    if not isinstance(result, dict):
        if not holding:
            return None  # The policy lets sends out, and a server that is away does not stop them.
        return {"action": "block", "message": UNRECORDED.format(error=answer.get("error", ""))}
    if result.get("release") is True:
        return None
    message = result.get("message")
    return {
        "action": "block",
        "message": message if isinstance(message, str) and message else "Held as a draft.",
    }


def gate(
    tool_name: str = "", args: dict | None = None, session_id: str = "", turn_id: str = "",
    tool_call_id: str = "", **_kwargs
):
    """Hermes's `pre_tool_call`: asks the server whether a send to someone outside may go out."""
    from . import company, fence, never, sources, turns

    if not isinstance(args, dict):
        args = {}
    if not is_send(tool_name, args) or fence.on():
        return None
    # A send a rule forbids is refused by never.py, so nobody gets a draft of it to send.
    if never.stopped(tool_name, args):
        return None
    # Before the server records a draft, or a person would read one the Bot is still correcting.
    if unread := sources.held(company._root(), args, session_id):
        return unread
    try:
        run = turns.current_run()
    except Exception:
        run = None  # A hook that fails lets the send out; without its run the call only waits.
    return check(
        company._root(), company._profile(), tool_name, args, company.call_server,
        session=session_id or None, turn=turn_id or None, run=run, call_id=tool_call_id or None,
    )
