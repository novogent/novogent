"""What each Bot did: every tool call Hermes ran, sent to the Novogent server in batches.

The `post_tool_call` hook runs on the Bot's turn, so it only queues a short record (the tool, how
it ended, how long it took, its arguments in short with secrets hidden) and returns; one worker
thread per process sends the queue through the channel. Neither the full arguments nor the result
leave Hermes, whose session keeps them. While the server cannot be reached the records are dropped:
the Bot's work never waits on them.

The run of a board card also says which step it begins, so that a long one is not taken for a Bot
that hangs, and which comments Hermes handed it while it worked, so that whoever wrote one sees it read.
"""

import atexit
import json
import queue
import re
import threading
import time

from . import trial, turns
from .channel import call_server

ROUTE = "actions"
NAME = "record"
# Tool Search's own catalog reads; the call it bridges reaches the hook under the real tool's name.
SKIPPED = frozenset({"tool_search", "tool_describe"})
OUTCOMES = frozenset({"ok", "error", "blocked"})
# What a Bot noted for one person is for them alone, and others read what the Bot did.
UNTOLD = frozenset({"keep_notes"})
# The same limit as ACTION_SUMMARY_MAX in packages/api/src/schemas/actions.ts.
SUMMARY_MAX = 200
# The same limit as ACTION_REASON_MAX there.
REASON_MAX = 300
# What Hermes says of a command that only ended with an error code, which is no reason.
_EXIT_CODE = re.compile(r"^(?:exit|error)?\s*(?:code\s*)?-?\d*$", re.IGNORECASE)
VALUE_MAX = 60
# Characters of what reached a run; the server takes twice as many, since it counts in UTF-16.
READ_MAX = 10_000
BATCH_MAX = 100
QUEUE_MAX = 1000
SEND_TIMEOUT_S = 5
FLUSH_AT_EXIT_S = 2

HIDDEN = "[hidden]"
_SECRET_KEY = re.compile(r"pass|secret|token|key|auth|cookie|credential|signature", re.IGNORECASE)
_SECRET_VALUE = re.compile(
    r"-----BEGIN [A-Z ]+-----.*?(?:-----END [A-Z ]+-----|$)"
    r"|\b(?:sk|pk|rk|ghp|gho|ghs|xox[abprs])[-_][A-Za-z0-9_-]{8,}"
    r"|\bBearer\s+\S+"
    r"|\b[A-Za-z0-9+/_=-]{32,}",
    re.DOTALL,
)


def _short(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1] + "…"


def summarize(args) -> str:
    """The arguments in one short line, with values under a secret-looking name or of a secret's
    shape hidden; best effort, so a record never carries more than a few words of each value."""
    if not isinstance(args, dict):
        return ""
    parts = []
    for key, value in args.items():
        name = str(key)
        if _SECRET_KEY.search(name):
            text = HIDDEN
        else:
            raw = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, default=str)
            text = _short(_SECRET_VALUE.sub(HIDDEN, " ".join(raw.split())), VALUE_MAX)
        parts.append(f"{name}: {text}")
    return _short("; ".join(parts), SUMMARY_MAX)


def reason_of(message) -> str | None:
    """Why a call did not run, in the words the Bot read, with secrets hidden; None when it says nothing."""
    text = " ".join(str(message or "").split())
    return None if _EXIT_CODE.match(text) else _short(_SECRET_VALUE.sub(HIDDEN, text), REASON_MAX)


# Hermes's own words for a call it did not run again, as against a limit on searches or helpers.
_REPEATS = frozenset({
    "repeated_exact_failure_steer",
    "idempotent_no_progress_steer",
    "repeated_successful_call_steer",
})


def repeat_of(error_type, result, turn_id) -> dict | None:
    """How often a call was made before Hermes refused to run it again; None for any other call."""
    if error_type not in ("guardrail_block", "tool_error") or not turn_id:
        return None
    try:
        said = json.loads(result)
        if error_type == "tool_error":
            # The file tools refuse the same search or read themselves and count the refused call.
            if said["guardrail_refusal"] is not True:
                return None
            count = said["already_searched"] if "already_searched" in said else said["already_read"]
        elif said["guardrail"]["code"] in _REPEATS:
            count = said["guardrail"]["count"]
        else:
            return None
        tries = int(count) - 1
    except (KeyError, TypeError, ValueError):
        return None
    return {"tries": max(1, tries), "turn": str(turn_id)[:256], "run": turns.current_run()}


class Recorder:
    """The queue and its worker; one per process, made on the first record."""

    def __init__(self, send):
        self._send = send
        self._queue: queue.Queue = queue.Queue(maxsize=QUEUE_MAX)
        self._started = False
        self._lock = threading.Lock()

    def add(self, profile: str, record: dict, kind: str = "actions") -> None:
        """Queues one record under the name the server reads it by: `actions`, `steps` or `read`."""
        try:
            self._queue.put_nowait((profile, kind, record))
        except queue.Full:
            return
        if not self._started:
            with self._lock:
                if not self._started:
                    self._started = True
                    threading.Thread(target=self._run, name="novogent-actions", daemon=True).start()
                    atexit.register(self.flush, FLUSH_AT_EXIT_S)

    def _take(self, first) -> list:
        batch = [first]
        while len(batch) < BATCH_MAX:
            try:
                batch.append(self._queue.get_nowait())
            except queue.Empty:
                break
        return batch

    def _deliver(self, batch: list) -> None:
        by_profile: dict[str, dict[str, list]] = {}
        for profile, kind, record in batch:
            by_profile.setdefault(profile, {}).setdefault(kind, []).append(record)
        for profile, records in by_profile.items():
            try:
                self._send(profile, records)
            except Exception:
                pass

    def _run(self) -> None:
        while True:
            self._deliver(self._take(self._queue.get()))

    def flush(self, within: float) -> None:
        """Sends what is still queued, for a process that is about to end."""
        deadline = time.monotonic() + within
        while time.monotonic() < deadline:
            try:
                first = self._queue.get_nowait()
            except queue.Empty:
                return
            self._deliver(self._take(first))


def _send(profile: str, records: dict) -> None:
    from .company import _root

    call_server(_root(), NAME, profile, records, route=ROUTE, timeout=SEND_TIMEOUT_S)


_recorder = Recorder(_send)


def _card(run) -> str | None:
    return run["id"] if run and run["kind"] == "card" else None


def begin(tool_name="", tool_call_id="", **_kwargs):
    """`on_tool_start`: the step a card's run begins; any other turn's steps are told once they end."""
    card = _card(turns.current_run()) if tool_name and tool_name not in SKIPPED else None
    if not card:
        return
    from .company import _profile

    step = {"card": card, "tool": str(tool_name)[:128], "call": tool_call_id or None, "at": int(time.time() * 1000)}
    _recorder.add(_profile(), step, "steps")


def heard(text="", **_kwargs):
    """`on_steer_drained`: words that reached a card's run while it worked, a new comment's among them."""
    card = _card(turns.current_run()) if text else None
    if not card:
        return
    from .company import _profile

    _recorder.add(_profile(), {"card": card, "text": str(text)[:READ_MAX]}, "read")


def shown(card: str, result) -> str:
    """The comments a run read by looking at its own card, as Hermes words new ones; the newest that fit."""
    try:
        found = json.loads(result)
        if found["task"]["id"] != card:
            return ""
        lines = [f"- {each['author']}: {str(each['body']).strip()}" for each in found["comments"]]
    except (KeyError, TypeError, ValueError):
        return ""
    while lines and len("\n".join(lines)) > READ_MAX:
        lines.pop(0)
    return "\n".join(lines)


def record(tool_name="", args=None, status=None, duration_ms=0, session_id="", tool_call_id="",
           error_message=None, error_type=None, result=None, turn_id="", **_kwargs):
    """Hermes calls this after each tool returns; it only queues the record."""
    if not tool_name or tool_name in SKIPPED:
        return
    # What a trial held did nothing, and the trial itself shows it.
    if status == "blocked" and trial.on():
        return
    from .company import _profile

    run = turns.current_run()
    card = _card(run)
    # Hermes steers only comments newer than the run's first look, so that look tells of the earlier ones.
    if card and tool_name == "kanban_show" and (text := shown(card, result)):
        _recorder.add(_profile(), {"card": card, "text": text}, "read")
    _recorder.add(
        _profile(),
        {
            "tool": str(tool_name)[:128],
            "outcome": status if status in OUTCOMES else "ok",
            "summary": "" if tool_name in UNTOLD else summarize(args),
            "reason": None if status in (None, "ok") or tool_name in UNTOLD else reason_of(error_message),
            "duration_ms": max(0, int(duration_ms or 0)),
            "at": int(time.time() * 1000),
            "session": session_id or None,
            "call": tool_call_id or None,
            "unattended": run is not None,
            "card": card,
            "repeat": repeat_of(error_type, result, turn_id),
        },
    )
