"""Verify the company's policy grant before each managed turn and tool call."""

import json
import stat
import time
from pathlib import Path
from uuid import UUID

from . import company, sends, turns

AUTHORITY_FILE = "authority.json"
# Hermes lets a turn through whose hook takes 30 s, so a refusal has to come well before that.
SETTLE_S = 12
AGAIN_S = 0.3
REFUSAL = "Novogent could not verify the current company policy. Work is paused until it can."
WITHDRAWN = (
    "The person this work runs for may no longer give this Bot work, so it stops here. Someone who "
    "may saves the routine or card again to take it over."
)
CHAT_WITHDRAWN = (
    "The person this conversation belongs to may no longer talk with this Bot, so it stops here."
)


def _unique(pairs):
    record = dict(pairs)
    if len(record) != len(pairs):
        raise ValueError("Duplicate policy field")
    return record


def _record(path: Path) -> dict | None:
    try:
        mode = path.lstat().st_mode
    except FileNotFoundError:
        return None
    if not stat.S_ISREG(mode):
        raise ValueError("Invalid policy file")
    record = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=_unique)
    if not isinstance(record, dict) or not isinstance(record.get("hold"), bool):
        raise ValueError("Invalid policy record")
    return record


def _policy(root: Path) -> tuple[str, bool] | None:
    folder = root / "novogent"
    grant = _record(folder / AUTHORITY_FILE)
    if grant is None:
        return None
    revision = grant.get("revision")
    if set(grant) != {"revision", "hold"} or not isinstance(revision, str) or str(UUID(revision)) != revision:
        raise ValueError("Invalid policy revision")
    held = _record(folder / sends.HOLD_FILE)
    if held != {"hold": grant["hold"]}:
        raise ValueError("Inconsistent send policy")
    return revision, grant["hold"]


def gate(session_id="", turn_id="", tool_name="", **_kwargs):
    """A managed home needs a fresh verdict for each call. A home without a grant file asks only
    about what depends on a person: a tool that acts for one, a routine's or a card's run, and a
    turn as it starts, which a loop or a goal also starts in a conversation nobody may use now.
    While the company publishes a change, such as a goal somebody saved, no grant holds, so the
    call waits a moment for the new one and then needs a verdict on that."""
    needed = True
    until = time.monotonic() + SETTLE_S
    try:
        root = company._root()
        policy = _policy(root)
        acts = {"acts": True} if tool_name in turns.ACTING else {}
        run = turns.current_run()
        # The server counts the turns nobody started, and refuses them past the owners' limit.
        starts = {} if tool_name else {"starts": True}
        # Without a grant an ordinary turn goes on while the server is away.
        needed = bool(policy or acts or run)
        if policy is None and not ((acts or run or not tool_name) and company.is_open(root)):
            return None
        while True:
            answer = company.call_server(
                root, "check_authority", company._profile(),
                {"revision": policy[0] if policy else None, **acts, **starts},
                session=session_id or None, turn=turn_id or None, run=run,
                # A busy server may answer late, and a call that needs a verdict ends without one.
                timeout=15 if acts else max(5, until - time.monotonic()) if needed else 5,
            )
            now = _policy(root)
            match answer:
                case {"ok": True, "result": {"allowed": False, "withdrawn": True}}:
                    return {"action": "block", "message": WITHDRAWN if run else CHAT_WITHDRAWN}
                case {"ok": True, "result": {"allowed": False, "waits": str(why)}} if why.strip():
                    return {"action": "block", "message": why}
                case {"ok": True, "result": {"allowed": True, **fields}, **extra} if not fields and not extra:
                    if now == policy:
                        return None
                case {"ok": True, "result": {"allowed": False, "changing": True}}:
                    pass
                case {"ok": True, "result": {"allowed": False}} if now != policy:
                    pass
                case _:
                    break
            # A grant that went away gives nothing to ask about.
            if now is None and policy is not None or time.monotonic() >= until:
                break
            policy = now
            time.sleep(AGAIN_S)
    except Exception:
        # Hermes skips a pre_llm_call callback that raises. Always return a veto on failure.
        pass
    return {"action": "block", "message": REFUSAL} if needed else None
