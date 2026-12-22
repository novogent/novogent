"""Routines and cards a Bot makes, reads or changes with Hermes's own tools.

Work it makes runs later with the rights of the person behind the turn that made or changed it, so
the Novogent server is asked before the call and told of what it made. Hermes's board knows no
person either: a card other than the run's own is opened only when that person may see it. A call
the server refuses does not run.
"""

import json

from . import company, turns

ROUTINES = "cronjob_manage"
CARDS = "kanban_create"
LINKS = "kanban_link"
REVIEW = "kanban_request_review"
# Hermes's other tools on one card, and how each uses it: a comment, a reason or a summary is read by
# the card's next run, its reviewer or the cards under it, so the work goes on with words from this
# turn. A run's own card is its own to report on.
_ON_A_CARD = {
    "kanban_show": "use",
    "kanban_attachments": "use",
    "kanban_heartbeat": "use",
    "kanban_attach": "steer",
    "kanban_attach_url": "steer",
    "kanban_comment": "steer",
    "kanban_unblock": "steer",
    "kanban_request_changes": "steer",
    REVIEW: "steer",
    "kanban_complete": "steer",
    "kanban_block": "steer",
    "kanban_schedule": "steer",
}
LIST = "kanban_list"
GUARDED = frozenset({ROUTINES, CARDS, LINKS, LIST, *_ON_A_CARD})
# What leaves the words of every routine as they are. `create` makes one, a run may carry words of
# its own (`prompt`), and any other action, one Hermes adds later included, counts as a rewrite.
_KEEPS_WORDS = frozenset({"list", "pause", "remove", "cancel"})
_RUNS = frozenset({"run", "run_now", "trigger"})
UNCHECKED = "Novogent could not check whose work this is, so nothing was changed. Try again later."
PROGRAM = (
    "A routine's script runs on the server itself, so this tool sets none. In an owner's turn set a file "
    "of the working folder with run_novogent_action, action routines.setCheck. To wake only when a web "
    "page changed, give `monitor` its http(s) address."
)


def _job_id(ref) -> str | None:
    """The ID of the routine `ref` names, as Hermes resolves it; None when Hermes will refuse it."""
    from cron.jobs import resolve_job_ref

    job = resolve_job_ref(str(ref or ""))
    return job["id"] if job else None


def _action(args: dict) -> str:
    """What a call does to the routines, read as Hermes reads it."""
    return str(args.get("action") or "").strip().lower()


def _runs_program(args: dict) -> bool:
    """Whether the call puts a program of the server before a routine, or moves the one it has."""
    action = _action(args)
    if action in _KEEPS_WORDS or action in _RUNS:
        return False
    if any(args.get(key) for key in ("script", "monitor_script", "interpreter", "no_agent")):
        return True
    # Hermes reads a `monitor` that is no web address as the path of a script.
    monitor = str(args.get("monitor") or "").strip().lower()
    if monitor and not monitor.startswith(("http://", "https://")):
        return True
    if action == "create" or not str(args.get("workdir") or "").strip():
        return False
    from cron.jobs import resolve_job_ref

    job = resolve_job_ref(str(args.get("job_id") or "")) or {}
    return bool(job.get("script") or job.get("monitor_script"))


def _others(ids, run: dict | None) -> list[str]:
    """The cards among `ids` that are not the run's own."""
    own = run["id"] if run and run["kind"] == "card" else None
    named = [ids] if isinstance(ids, str) else ids if isinstance(ids, (list, tuple)) else []
    return list(dict.fromkeys(card for each in named if (card := str(each or "").strip()) and card != own))


def _questions(tool_name: str, args: dict, run: dict | None) -> list[dict]:
    """What to ask the server before the call; empty for a card tool on the run's own card."""
    if tool_name == LIST:
        return [{"op": "may_list"}]
    if tool_name != ROUTINES:
        if tool_name == LINKS:
            how, ids = "steer", [args.get("parent_id"), args.get("child_id")]
        elif tool_name == CARDS:
            how, ids = "parent", args.get("parents")
        else:
            how, ids = _ON_A_CARD[tool_name], args.get("task_id")
        cards = _others(ids, run)
        asked = [{"op": "may_touch", "ids": cards, "as": how}] if cards else []
        to = args.get("assignee") if tool_name == CARDS else args.get("reviewer") if tool_name == REVIEW else None
        # Hermes writes any value that is not empty as text, a number included.
        return [*asked, {"op": "may_hand", "assignee": str(to).strip()}] if to else asked
    action = _action(args)
    if action == "create" or action in _KEEPS_WORDS or (action in _RUNS and not args.get("prompt")):
        return [{"op": "may_schedule"}]
    job = _job_id(args.get("job_id"))
    if not job:
        return [{"op": "may_schedule"}]
    return [{"op": "may_start" if action in _RUNS else "may_schedule", "id": job}]


def gate(tool_name="", args=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `pre_tool_call`: refuses work the person behind the turn may not see or give."""
    if tool_name not in GUARDED:
        return None
    try:
        root = company._root()
        if not company.is_open(root):
            return None
        run = turns.current_run()
        args = args if isinstance(args, dict) else {}
        if tool_name == ROUTINES and _runs_program(args):
            return {"action": "block", "message": PROGRAM}
        for question in _questions(tool_name, args, run):
            answer = company.call_server(
                root, "note_work", company._profile(), question,
                session=session_id or None, turn=turn_id or None, run=run,
            )
            if answer.get("ok") is not True or answer.get("result") != {"allowed": True}:
                error = answer.get("error")
                return {"action": "block", "message": error if isinstance(error, str) and error else UNCHECKED}
    except Exception:
        return {"action": "block", "message": UNCHECKED}
    return None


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
    if tool_name != ROUTINES:
        return None
    action = _action(args)
    if action == "create":
        return {"op": "scheduled", "id": made["job_id"]} if isinstance(made.get("job_id"), str) else None
    if action in _KEEPS_WORDS or action in _RUNS:
        return None
    # Named again after a change: the server keeps its result out of another person's chat. Hermes's
    # answer comes first, because the call may have renamed the routine it named.
    changed = made.get("job")
    job = changed.get("job_id") if isinstance(changed, dict) else _job_id(args.get("job_id"))
    return {"op": "scheduled", "id": job} if isinstance(job, str) else None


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
