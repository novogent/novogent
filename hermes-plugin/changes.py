"""Whether anything happened here since a routine's last completed run.

A routine that runs only after changes has a small script Novogent writes into the Bot's `scripts/`.
Hermes runs it before the Bot, outside this package, and it loads this file by its path: nothing at
the top may import from the plugin. `check` compares the board, the working folder and the goals
with the last completed run, and ends the run without the Bot when all three stand as they did.

The routine's own work is no news to it. The hooks note when each of its tool calls ran, and what
changed in those moments does not count. A run that failed leaves the old point in time in place.
"""

import json
import os
import re
import threading
import time
from hashlib import sha256
from pathlib import Path

NAME = re.compile(r"^novogent-changes-[0-9a-f]{16}\.py$")
# What the board writes while nothing about the work itself changes.
NOISE = ("heartbeat", "claim_rejected", "respawn_guarded", "skipped_nonspawnable", "worker_registered")
SKIPPED = frozenset({"node_modules", "__pycache__"})
# A folder too large to look through in this time counts as changed.
WALK_S = 20
_lock = threading.Lock()


def _read(place: Path) -> dict:
    try:
        held = json.loads(place.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return held if isinstance(held, dict) else {}


def _write(place: Path, held: dict) -> None:
    draft = place.with_suffix(".tmp")
    draft.write_text(json.dumps(held), encoding="utf-8")
    draft.replace(place)


def _is_own(start: float, end: float, own: list) -> bool:
    return any(began <= end and start <= ended for began, ended in own)


def _board(since: float, own: list) -> bool:
    from hermes_cli.kanban_db_connect import connect_closing

    # The board keeps whole seconds.
    marks = ",".join("?" * len(NOISE))
    with connect_closing() as conn:
        rows = conn.execute(
            f"SELECT DISTINCT created_at FROM task_events WHERE created_at >= ? AND kind NOT IN ({marks})",
            (int(since), *NOISE),
        ).fetchall()
    return any(not _is_own(row[0], row[0] + 1, own) for row in rows)


def _touched(place: str) -> float:
    held = os.stat(place, follow_symlinks=False)
    # A file moved or copied in keeps its old modification time; Windows has no time of change.
    return held.st_mtime if os.name == "nt" else held.st_ctime


def _files(folder: str, since: float, own: list) -> bool:
    if not folder:
        return False
    ends = time.monotonic() + WALK_S
    # The folder itself first: one that is not there any more cannot be compared.
    _touched(folder)
    for place, folders, names in os.walk(folder):
        folders[:] = [name for name in folders if not name.startswith(".") and name not in SKIPPED]
        seen = [place, *(os.path.join(place, name) for name in names if not name.startswith("."))]
        for path in seen:
            if time.monotonic() > ends:
                return True
            try:
                at = _touched(path)
            except OSError:
                continue
            if at > since and not _is_own(at, at, own):
                return True
    return False


def _goals_file() -> Path:
    from hermes_constants import get_default_hermes_root

    return get_default_hermes_root() / "novogent" / "goals.md"


def _goals() -> str:
    """The goals as they stand. The server writes the same words again at each start."""
    try:
        return sha256(_goals_file().read_bytes()).hexdigest()
    except OSError:
        return ""


def changed(held: dict, folder: str, goals: str) -> list[str]:
    """What is not as the last completed run left it."""
    since, own = held["since"], held.get("own") or []
    return [
        name
        for name, is_new in (
            ("the board", lambda: _board(since, own)),
            ("files", lambda: _files(folder, since, own)),
            ("goals", lambda: goals != held.get("goals")),
        )
        if is_new()
    ]


def check(script: str, folder: str) -> None:
    """Prints what changed for the Bot, or the line by which Hermes ends the run without it."""
    place = Path(script).with_suffix(".json")
    now = time.time()
    goals = _goals()
    held = _read(place)
    if "since" not in held:
        told = "This is the first run that looks for changes since the last one."
    else:
        try:
            found = changed(held, folder, goals)
        except Exception:
            # A run too many costs less than a review that never comes.
            told = "What changed since the last run could not be told."
        else:
            if not found:
                print(json.dumps({"wakeAgent": False}))
                return
            told = f"Changed since the last completed run: {', '.join(found)}."
    _write(place, {**held, "pending": {"since": now, "own": [], "goals": goals}})
    print(told)


def _place() -> Path | None:
    """Where the run under way keeps what it compares with; None for any other work."""
    from cron.execution_identity import current_cron_execution

    execution = current_cron_execution()
    if not execution:
        return None
    from cron.jobs import get_job
    from hermes_constants import get_hermes_home

    script = str((get_job(execution.job_id) or {}).get("script") or "")
    return get_hermes_home() / "scripts" / f"{script[:-3]}.json" if NAME.match(script) else None


def note(duration_ms=0, **_kwargs):
    """`post_tool_call`: what changed while the routine's own tool ran is its own doing."""
    place = _place()
    if place is None:
        return
    ended = time.time()
    began = ended - max(0, duration_ms or 0) / 1000
    with _lock:
        held = _read(place)
        run = held.get("pending") or held
        if "since" not in run:
            return
        run["own"] = [*(run.get("own") or []), [began, ended]]
        try:
            if _goals_file().stat().st_mtime >= began:
                run["goals"] = _goals()
        except OSError:
            pass
        _write(place, held)


def finish(completed=False, **_kwargs):
    """`on_session_end`: the next run compares with this one, if it came to its end."""
    place = _place() if completed else None
    if place is None:
        return
    with _lock:
        pending = _read(place).get("pending")
        if pending:
            _write(place, pending)
