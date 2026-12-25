"""What the run of a routine or a card is told about itself, which its instruction cannot say.

Hermes starts a time that passed while nothing ran as one run when it can run again, and tells the
Bot nothing of it. Without this note a reminder that comes six hours late reads as if it were on time.

A routine that knows its last report gets the newest one Hermes kept above its instruction. Hermes
keeps the text of a failed run the same way, as "previous run's output".

The Novogent server knows who checks a card and what the last check left open, and says it to the
Bot that works on the card and to the one that checks it. It also knows what earlier attempts at a
card already sent, and what a routine's failed run did, so that the next one does not send it twice.
"""

from datetime import datetime, timedelta

from . import company, notes, turns

WORK_TAG = "novogent-this-work"
WAIT_S = 5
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


def failed_before(execution) -> int | None:
    """When the routine's last run began (ms), if it did not finish; None when it did or there is none."""
    from cron.executions import list_executions

    # The due scan's note about a slot nobody ran is no run.
    earlier = (
        row for row in list_executions(job_id=execution.job_id, limit=20)
        if row["id"] != execution.execution_id and row["status"] != "missed"
    )
    last = next(earlier, None)
    if not last or last["status"] not in ("failed", "unknown", "cancelled"):
        return None
    began = last.get("started_at") or last["claimed_at"]
    return int(datetime.fromisoformat(began).timestamp() * 1000)


def from_server(session_id="", turn_id="", **known) -> str:
    """What the server knows of the run's own work; empty when there is nothing or no answer."""
    try:
        answer = company.call_server(
            company._root(), "run_note", company._profile(), known,
            session=session_id or None, turn=turn_id or None, run=turns.current_run(), timeout=WAIT_S,
        )
    except Exception:
        return ""
    result = answer.get("result") if answer.get("ok") is True else None
    text = result.get("text") if isinstance(result, dict) else None
    return text if isinstance(text, str) else ""


def tell(conversation_history=None, session_id="", turn_id="", **_kwargs):
    """`pre_llm_call`: the run's lateness, its last report, who checks its card and what was sent."""
    from cron.execution_identity import current_cron_execution

    execution = current_cron_execution()
    if not execution:
        run = turns.current_run()
        text = from_server(session_id, turn_id) if run and run["kind"] == "card" else ""
        return notes.due(WORK_TAG, text, conversation_history, turn_id) if text else None
    failed_at = failed_before(execution)
    told = [
        (LATE_TAG, late(execution)),
        (LAST_TAG, LAST if knows_last_report(execution.job_id) else ""),
        (WORK_TAG, from_server(session_id, turn_id, failed_at=failed_at) if failed_at else ""),
    ]
    due = [notes.due(tag, text, conversation_history, turn_id) for tag, text in told if text]
    contexts = [each["context"] for each in due if each]
    return {"context": "\n\n".join(contexts)} if contexts else None
