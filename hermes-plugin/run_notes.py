"""What a routine's run is told about itself, when Hermes knows it and the instruction cannot.

Hermes starts a time that passed while nothing ran as one run when it can run again, and tells the
Bot nothing of it. Without this note a reminder that comes six hours late reads as if it were on time.

A routine that knows its last report gets the newest one Hermes kept above its instruction. Hermes
keeps the text of a failed run the same way, as "previous run's output".
"""

from datetime import datetime, timedelta

from . import notes

LATE_TAG = "novogent-late-run"
LAST_TAG = "novogent-last-report"
LAST = (
    "Your previous run's output, when it stands above, is your last report. Say what is new or changed "
    "since then instead of repeating it. When the instruction asks for the same words or the whole "
    "result each time, as a reminder does, give them in full all the same. When that text is an error "
    "and not a report, the last run failed: do this run's work in full and do not read the error as news."
)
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


def knows_last_report(job_id: str) -> bool:
    """Whether the routine reads its own last result, which Hermes keeps as `self` or as its id."""
    from cron.jobs import get_job

    refs = (get_job(job_id) or {}).get("context_from") or []
    return any(str(ref).strip().lower() in ("self", job_id) for ref in ([refs] if isinstance(refs, str) else refs))


def tell(conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: the run's lateness and how to read its last report, once per run."""
    from cron.execution_identity import current_cron_execution

    execution = current_cron_execution()
    if not execution:
        return None
    told = [(LATE_TAG, late(execution)), (LAST_TAG, LAST if knows_last_report(execution.job_id) else "")]
    due = [notes.due(tag, text, conversation_history, turn_id) for tag, text in told if text]
    contexts = [each["context"] for each in due if each]
    return {"context": "\n\n".join(contexts)} if contexts else None
