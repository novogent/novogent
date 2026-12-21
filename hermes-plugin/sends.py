"""Held sends: when the company's operating policy holds them, a Bot's message to someone outside
the company waits as a draft that a person sends or cancels in Novogent.

The Novogent server writes `novogent/held-sends.json` with the policy. This `pre_tool_call` hook
blocks a send while it holds, after the server records it as a draft; the person's Send makes the
server let exactly that call (the same tool and arguments) through once when the Bot makes it again.
"""

import hashlib
import json
from pathlib import Path

HOLD_FILE = "held-sends.json"

# The tools a Bot reaches someone outside the company with at Hermes 0.23.6, with the actions that
# send where a tool also does other things. Hermes registers no agent-callable send_message
# (gateway/outbound/send.py), and a connection's (MCP) tool tells a plugin nothing about whether it
# sends, so the policy screen names those as not held.
SENDERS: dict[str, frozenset[str] | None] = {
    "a2a_call": None,
    "a2a_orchestrate": None,
    "discord": frozenset({"create_thread"}),
    "discord_admin": frozenset({"create_thread"}),
}

UNRECORDED = (
    "The company holds messages to people outside it until a person sends them, and this draft "
    "could not be recorded, so it was not sent: {error} Try again later."
)


def is_send(tool_name: str, args: dict) -> bool:
    """Whether the call reaches someone outside the company."""
    if tool_name not in SENDERS:
        return False
    actions = SENDERS[tool_name]
    return actions is None or args.get("action") in actions


def holds(root: Path) -> bool:
    """Whether the policy holds sends; a file that is missing or unreadable holds nothing."""
    try:
        stored = json.loads((root / "novogent" / HOLD_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return isinstance(stored, dict) and stored.get("hold") is True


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
