"""Verify the company's policy grant before each managed turn and tool call."""

import json
import stat
from pathlib import Path
from uuid import UUID

from . import company, sends

AUTHORITY_FILE = "authority.json"
REFUSAL = "Novogent could not verify the current company policy. Work is paused until it can."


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


def gate(**_kwargs):
    """Unmanaged homes have no grant file. A managed home needs a fresh verdict for each call."""
    try:
        root = company._root()
        policy = _policy(root)
        if policy is None:
            return None
        answer = company.call_server(
            root, "check_authority", company._profile(), {"revision": policy[0]}, timeout=5
        )
        match answer:
            case {"ok": True, "result": {"allowed": True, **fields}, **extra} if not fields and not extra:
                if _policy(root) == policy:
                    return None
    except Exception:
        # Hermes skips a pre_llm_call callback that raises. Always return a veto on failure.
        pass
    return {"action": "block", "message": REFUSAL}
