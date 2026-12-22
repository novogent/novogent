"""Messages a Bot sends another Bot with Hermes's own tools, `message_agent` and a routine's delivery.

A Bot writes to another only over a link an owner made, and only for a person who may talk with that
Bot themselves. Hermes knows neither, so the Novogent server is asked before each send. A name that
is no Bot of this Hermes home (a peer gateway, a computer Hermes Desktop relays to) is refused:
nothing says which company Bot it is, and `ask_teammate` reaches the company's Bots elsewhere.
"""

import json
import re
from pathlib import Path

from . import company, turns

SEND = "message_agent"
# The IDs Hermes gives a message to a Bot of this home; one it relays elsewhere has another form.
_DELIVERY = re.compile(r"[0-9a-f]{64}")
ROUTINES = "cronjob_manage"
UNCHECKED = "Novogent could not check whether you may write to that Bot, so nothing was sent. Carry on without it."
ELSEWHERE = (
    "{names}: no Bot on this computer has that name, so nothing was sent to anybody. For a teammate "
    "on another computer use ask_teammate with its company Bot ID."
)
DELIVERY = (
    "A routine does not post into another Bot's chat or a group. Have the routine ask that Bot with ask_teammate "
    "when it runs, or keep its result with deliver local."
)
FAILURES = (
    "A routine's failures go where its results go, so failure_deliver names no other place and nothing was "
    "changed. Leave it out, or set it to local to keep failures to the routine's own page."
)


def _recipients(target: str) -> tuple[list[str], list[str]]:
    """The profiles `target` reaches, in Hermes's own resolution, and the names that reach none here."""
    from bots.dm_coordination import _destination, split_targets
    from bots.dm_delivery import Sender
    from bots.roster_probe import _peers, _roster

    root = Path(company._root())
    sender = Sender(
        home=str(root), root=root, me=company._profile(), roster_homes=dict(_roster(root)),
        peers=_peers(root), teammates=[], task_id=None, agent=None,
    )
    found = {name: _destination(name, sender) for name in split_targets(target, sender)}
    here = [recipient for transport, recipient in found.values() if transport == "local"]
    return here, [name for name, (transport, _to) in found.items() if transport != "local"]


def _block(message: str) -> dict:
    return {"action": "block", "message": message}


def _lane(targets) -> list[str]:
    listed = targets if isinstance(targets, (list, tuple)) else [targets]
    return [name for each in listed for part in str(each or "").split(",") if (name := part.strip())]


def _posts_elsewhere(args: dict) -> bool:
    """Whether a routine's delivery names another Bot's chat or a group's room."""
    from cron.scheduler_delivery import parse_bot_chat_deliver_token

    parts = _lane(args.get("deliver"))
    names = [parse_bot_chat_deliver_token(part) for part in parts]
    return any(part.lower().startswith("room:") for part in parts) or any(
        name and name.lower() != company._profile() for name in names
    )


def gate(tool_name="", args=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `pre_tool_call`: refuses a message the server does not allow, also while it is away."""
    if tool_name not in (SEND, ROUTINES):
        return None
    args = args if isinstance(args, dict) else {}
    try:
        if tool_name == ROUTINES:
            if _posts_elsewhere(args):
                return _block(DELIVERY)
            # Novogent keeps a result private by where the routine delivers and reads no second lane.
            failures = {name.lower() for name in _lane(args.get("failure_deliver"))}
            return _block(FAILURES) if failures - {"local"} else None
        # Withdrawing one's own message sends nothing; Hermes checks who wrote it.
        if str(args.get("cancel") or "").strip():
            return None
        here, elsewhere = _recipients(str(args.get("target") or ""))
        if elsewhere:
            return _block(ELSEWHERE.format(names=", ".join(elsewhere)))
        if not here:
            return None  # Hermes refuses a call without a target itself.
        answer = company.call_server(
            company._root(), "note_message", company._profile(), {"to": here},
            session=session_id or None, turn=turn_id or None, run=turns.current_run(),
        )
    except Exception:
        return _block(UNCHECKED)
    if answer.get("ok") is True and answer.get("result") == {"allowed": True}:
        return None
    error = answer.get("error")
    return _block(error if isinstance(error, str) and error else UNCHECKED)


def _deliveries(args: dict, result) -> list[tuple[str, str]]:
    """The profile and the delivery's ID of each message Hermes says it handed over."""
    try:
        answer = json.loads(result) if isinstance(result, str) else result
    except ValueError:
        return []
    if not isinstance(answer, dict):
        return []
    several = answer.get("fan_out")
    acks = several if isinstance(several, list) else [answer]
    found = []
    for ack in acks:
        # An answer without a status, or a failed one, says that nothing was sent.
        if not isinstance(ack, dict) or ack.get("status") in (None, "failed"):
            continue
        # Hermes leaves the name out where it could not confirm the one message it sent.
        name, delivery = ack.get("to") or args.get("target"), ack.get("delivery_id")
        if not isinstance(name, str) or not isinstance(delivery, str) or not _DELIVERY.fullmatch(delivery):
            continue
        here, elsewhere = _recipients(name)
        if len(here) == 1 and not elsewhere:
            found.append((here[0], delivery))
    return found


def record(tool_name="", args=None, result=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `post_tool_call`: names each delivery, so that the turn it starts works for the person
    behind this one. A delivery the server never hears of acts for nobody."""
    args = args if isinstance(args, dict) else {}
    if tool_name != SEND or str(args.get("cancel") or "").strip():
        return
    root = company._root()
    if not company.is_open(root):
        return
    for profile, delivery in _deliveries(args, result):
        company.call_server(
            root, "note_delivery", company._profile(), {"to": profile, "delivery": delivery},
            session=session_id or None, turn=turn_id or None, run=turns.current_run(),
        )
