"""The budget stop in every turn of a stopped Bot.

The Novogent server writes `novogent/budget-stop.json` in a Bot's home when the Bot reaches its
budget or its subscription is down to the share the company keeps back, and removes it when the
budget is raised, the Bot is resumed, or a new month or the subscription's next period starts.
Hermes's own stop, the ESTOP sentinel, holds a home's cron and messaging turns but not a turn
submitted through the gateway, which is how Novogent's chat and other Bots reach a Bot, and the
main profile's home is the root every profile shares. This `pre_llm_call` hook refuses the turn
before any model call, whatever started it: a chat, a routine, a Kanban worker or another Bot.
"""

import json
from pathlib import Path

STOP_FILE = "budget-stop.json"

REFUSAL = (
    "This Bot is stopped because it reached a limit on its model use. A person can change the "
    "limit or resume the Bot in Novogent's Budget screen."
)


def _home() -> Path:
    from hermes_constants import get_hermes_home

    return Path(get_hermes_home())


def stop_reason(home: Path) -> str | None:
    """The stop's reason when the home holds the stop file, else None."""
    path = home / "novogent" / STOP_FILE
    if not path.is_file():
        return None
    try:
        stored = json.loads(path.read_text(encoding="utf-8"))
        reason = stored.get("reason") if isinstance(stored, dict) else None
    except (OSError, ValueError):
        reason = None
    return reason if isinstance(reason, str) and reason.strip() else ""


def gate(**_kwargs):
    """Blocks the turn of a Bot its budget stopped; a budget is a monthly limit, not a lock, so a
    home that cannot be read lets the turn through."""
    try:
        reason = stop_reason(_home())
    except Exception:
        return None
    if reason is None:
        return None
    return {"action": "block", "message": f"{REFUSAL} {reason}".strip()}
