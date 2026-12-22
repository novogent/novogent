"""Routines and cards a Bot makes with Hermes's own tools, `cronjob_manage` and `kanban_create`.

Such work runs later with the rights of the person behind the turn that made or changed it, so the
Novogent server is asked before the call and told of what it made. A call it refuses does not run.
"""

import json

from . import company, turns

ROUTINES = "cronjob_manage"
CARDS = "kanban_create"
# What changes the words or the owner of a routine that already exists.
_REWRITES = frozenset({"update", "resume"})
UNCHECKED = "Novogent could not check whose work this is, so nothing was changed. Try again later."


def _job_id(ref) -> str | None:
    """The ID of the routine `ref` names, as Hermes resolves it; None when Hermes will refuse it."""
    from cron.jobs import resolve_job_ref

    job = resolve_job_ref(str(ref or ""))
    return job["id"] if job else None


def _question(tool_name: str, args: dict) -> dict | None:
    """What to ask the server before the call; None for a call that gives nobody work."""
    if tool_name == CARDS:
        assignee = args.get("assignee")
        return {"op": "may_hand", "assignee": assignee} if isinstance(assignee, str) else None
    action = str(args.get("action") or "").strip().lower()
    if tool_name != ROUTINES or action == "list":
        return None
    if action not in _REWRITES:
        return {"op": "may_schedule"}
    job = _job_id(args.get("job_id"))
    return {"op": "may_schedule", "id": job} if job else None


def gate(tool_name="", args=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `pre_tool_call`: refuses work the person behind the turn may not give."""
    if tool_name not in (ROUTINES, CARDS):
        return None
    try:
        root = company._root()
        if not company.is_open(root):
            return None
        question = _question(tool_name, args if isinstance(args, dict) else {})
        if question is None:
            return None
        answer = company.call_server(
            root, "note_work", company._profile(), question,
            session=session_id or None, turn=turn_id or None, run=turns.current_run(),
        )
    except Exception:
        return {"action": "block", "message": UNCHECKED}
    if answer.get("ok") is True and answer.get("result") == {"allowed": True}:
        return None
    error = answer.get("error")
    return {"action": "block", "message": error if isinstance(error, str) and error else UNCHECKED}


def _made(tool_name: str, args: dict, result) -> dict | None:
    """The routine or card a finished call made."""
    try:
        made = json.loads(result) if isinstance(result, str) else result
    except ValueError:
        return None
    if not isinstance(made, dict):
        return None
    if tool_name == CARDS and isinstance(made.get("task_id"), str):
        return {"op": "handed", "id": made["task_id"]}
    action = str(args.get("action") or "").strip().lower()
    if tool_name != ROUTINES:
        return None
    if action == "create" and isinstance(made.get("job_id"), str):
        return {"op": "scheduled", "id": made["job_id"]}
    # Named again after a change: the server keeps its result out of another person's chat.
    job = _job_id(args.get("job_id")) if action in _REWRITES else None
    return {"op": "scheduled", "id": job} if job else None


def record(tool_name="", args=None, result=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `post_tool_call`: names what was made. Work the server never hears of only reads."""
    if tool_name not in (ROUTINES, CARDS):
        return
    made = _made(tool_name, args if isinstance(args, dict) else {}, result)
    root = company._root()
    if made and company.is_open(root):
        company.call_server(
            root, "note_work", company._profile(), made,
            session=session_id or None, turn=turn_id or None, run=turns.current_run(),
        )
