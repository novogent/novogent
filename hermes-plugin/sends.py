"""Held sends: while the company's operating policy holds them, a Bot's message to someone outside
the company waits as a draft that a person sends or cancels in Novogent.

The Novogent server writes `novogent/held-sends.json` with the policy. This `pre_tool_call` hook
blocks a send while it holds, after the server records it as a draft; the person's Send makes the
server let exactly that call (the same tool and arguments) through once when the Bot makes it again.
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
COMMANDS = re.compile(
    r"\bhimalaya\b[^|;&\n]*\b(?:(?:message|template)\s+send|message\s+(?:write|reply|forward))\b"
    r"|\bgmail\s+(?:send|reply)\s+[^|;&\s]"
    r"|\bcalendar\s+create\b[^|;&\n]*--attendees\b"
    r"|\bxurl\b[^|;&\n]*\s(?:post|reply|quote|repost|dm)\s"
    r"|\bimsg\s+send\b"
    r"|\bhermes\b[^|;&\n]*\ssend\s[^|;&\n]*--to\b"
    r"|\btelephony\.py\b[^|;&\n]*\s(?:twilio-send-sms|twilio-call|ai-call)\s"
    r"|\s(?:twilio-send-sms|twilio-call|ai-call)\s+[\"'+\d]"
)

UNRECORDED = (
    "The company holds messages to people outside it until a person sends them, and this draft "
    "could not be recorded, so it was not sent: {error} Try again later."
)


def _named(args: dict, names: frozenset[str]) -> bool:
    """Whether the call fills one of these arguments, however the tool spells it."""
    return any(value and re.sub(r"[^a-z]", "", str(key).lower()) in names for key, value in args.items())


def _connection_sends(tool_name: str, args: dict) -> bool:
    """Whether a connection's tool sends: by the words of its name, then by whom the call names."""
    name = tool_name.split("__", 2)[-1]
    spaced = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", name)
    words = [word for word in re.split(r"[^a-z0-9]+", spaced.lower()) if word]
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


def is_send(tool_name: str, args: dict) -> bool:
    """Whether the call reaches someone outside the company."""
    if tool_name == "terminal":
        command = args.get("command")
        return isinstance(command, str) and COMMANDS.search(command) is not None
    if tool_name.startswith(CONNECTED):
        return _connection_sends(tool_name, args)
    if tool_name not in SENDERS:
        return False
    actions = SENDERS[tool_name]
    return actions is None or args.get("action") in actions


def holds(root: Path) -> bool:
    """Whether the policy holds sends. A Hermes with no file belongs to no company yet, so nothing
    is held; a file that cannot be read holds, since a send cannot be taken back."""
    try:
        stored = json.loads((root / "novogent" / HOLD_FILE).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return False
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
    root: Path, profile: str, tool_name: str, args: dict, call, *, session: str | None = None
) -> dict | None:
    """The hook's verdict: nothing for a call that goes out, a block for one that waits."""
    if not is_send(tool_name, args) or not holds(root):
        return None
    answer = call(
        root,
        "hold_send",
        profile,
        {"tool": tool_name, "args": args, "digest": digest(tool_name, args)},
        session=session,
    )
    result = answer.get("result") if answer.get("ok") is True else None
    if not isinstance(result, dict):
        return {"action": "block", "message": UNRECORDED.format(error=answer.get("error", ""))}
    if result.get("release") is True:
        return None
    message = result.get("message")
    return {
        "action": "block",
        "message": message if isinstance(message, str) and message else "Held as a draft.",
    }


def gate(tool_name: str = "", args: dict | None = None, session_id: str | None = None, **_kwargs):
    """Hermes's `pre_tool_call`: holds a send to someone outside the company while the policy does."""
    from . import company

    if not isinstance(args, dict):
        args = {}
    return check(
        company._root(), company._profile(), tool_name, args, company.call_server, session=session_id
    )
