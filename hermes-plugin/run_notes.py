"""What a routine's run is told about itself, when Hermes knows it and the instruction cannot.

Hermes starts a time that passed while nothing ran as one run when it can run again, and tells the
Bot nothing of it. Without this note a reminder that comes six hours late reads as if it were on time.
"""

from datetime import datetime, timedelta

from . import notes

LATE_TAG = "novogent-late-run"
# The same limit as LATE_START_MS in packages/api/src/routers/routines.ts, by which people read it.
LATE = timedelta(minutes=15)


def _on_the_clock(at: datetime) -> str:
    """The moment on the clock Hermes runs this profile by, with its offset."""
    from hermes_time import now

    return at.astimezone(now().tzinfo).strftime("%Y-%m-%d %H:%M (UTC%z)")


def late(execution) -> str:
    """What a run that started after its time is told; empty for one on time or off the schedule."""
    if not execution or not execution.scheduled_instant or not execution.started_at:
        return ""
    due = datetime.fromisoformat(execution.scheduled_instant)
    started = datetime.fromisoformat(execution.started_at)
    if started - due < LATE:
        return ""
    return (
        f"This run is late. It was due at {_on_the_clock(due)} and started at {_on_the_clock(started)}. "
        "It stands for every time that passed since then. Do the work as of now. When the result is a "
        "reminder or names a time, say first that it comes late and when it was due."
    )


def tell(conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: the run's lateness, once per run."""
    from cron.execution_identity import current_cron_execution

    text = late(current_cron_execution())
    return notes.due(LATE_TAG, text, conversation_history, turn_id) if text else None
