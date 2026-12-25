"""Routines and cards a Bot makes, reads or changes with Hermes's own tools.

Work it makes runs later with the rights of the person behind the turn that made or changed it. A
card is asked for before the call and named to the Novogent server after it. A routine is made and
changed through Novogent's own actions alone: Hermes saves one its tool proposes when the turn has
ended, with no word to a plugin, so nobody would stand behind it. Hermes's board knows no person
either: a card other than the run's own is opened only when that person may see it. A call the
server refuses does not run.

Work that another Bot checks is handed to that Bot instead of being finished, and the checker ends
the card by the verdict it reported; the server says how (packages/api/src/company/card-checks.ts).
"""

import json

from . import company, fence, turns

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
# How a run ends its part of its own card. A card another Bot checks ends only through that check.
_ENDS = {"kanban_complete": "complete", REVIEW: "review", "kanban_request_changes": "changes"}
LIST = "kanban_list"
GUARDED = frozenset({ROUTINES, CARDS, LINKS, LIST, *_ON_A_CARD})
# What leaves the words of every routine as they are; a run may carry words of its own (`prompt`).
# Any other action makes, changes or resumes one, one Hermes adds later included.
_KEEPS_WORDS = frozenset({"list", "pause", "remove", "cancel"})
_RUNS = frozenset({"run", "run_now", "trigger"})
UNCHECKED = "Novogent could not check whose work this is, so nothing was changed. Try again later."
ELSEWHERE = (
    "Nothing was changed: here this tool only lists, runs, pauses, cancels and removes routines. Make one with "
    "run_novogent_action, action routines.create, change it with routines.update and turn it on with "
    "routines.setOn. find_novogent_action with \"routines\" gives their input."
)


def _job_id(ref) -> str | None:
    """The ID of the routine `ref` names, as Hermes resolves it; None when Hermes will refuse it."""
    from cron.jobs import resolve_job_ref

    job = resolve_job_ref(str(ref or ""))
    return job["id"] if job else None


def _action(args: dict) -> str:
    """What a call does to the routines, read as Hermes reads it."""
    return str(args.get("action") or "").strip().lower()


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
    job = _job_id(args.get("job_id")) if _action(args) in _RUNS and args.get("prompt") else None
    return [{"op": "may_start", "id": job} if job else {"op": "may_schedule"}]


def _ending(tool_name: str, args: dict, run: dict | None) -> dict | None:
    """What to ask before a run ends its part of its own card; None for every other call."""
    how = _ENDS.get(tool_name)
    if not how or not run or run["kind"] != "card" or _others(args.get("task_id"), run):
        return None
    reviewer = args.get("reviewer")
    return {"how": how, **({"reviewer": str(reviewer).strip()} if reviewer else {})}


def gate(tool_name="", args=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `pre_tool_call`: refuses work the person behind the turn may not see or give."""
    if tool_name not in GUARDED:
        return None
    try:
        root = company._root()
        if not company.is_open(root) or fence.holds(tool_name, args):
            return None
        run = turns.current_run()
        args = args if isinstance(args, dict) else {}
        if tool_name == ROUTINES and _action(args) not in _KEEPS_WORDS | _RUNS:
            return {"action": "block", "message": ELSEWHERE}
        ending = _ending(tool_name, args, run)
        if ending:
            answer = company.call_server(
                root, "end_card", company._profile(), ending,
                session=session_id or None, turn=turn_id or None, run=run,
            )
            result = answer.get("result") if answer.get("ok") is True else None
            # Finished work never waits for a server that is away; the card then shows it unchecked.
            if isinstance(result, dict) and result.get("allowed") is False:
                return {"action": "block", "message": str(result.get("message") or UNCHECKED)}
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


def _made(result) -> dict | None:
    """The card a finished call made."""
    try:
        made = json.loads(result) if isinstance(result, str) else result
    except ValueError:
        return None
    card = made.get("task_id") if isinstance(made, dict) else None
    return {"op": "handed", "id": card} if isinstance(card, str) else None


def record(tool_name="", args=None, result=None, session_id="", turn_id="", **_kwargs):
    """Hermes's `post_tool_call`: names the card made. Work the server never hears of only reads."""
    if tool_name != CARDS:
        return
    made = _made(result)
    root = company._root()
    if made and company.is_open(root):
        company.call_server(
            root, "note_work", company._profile(), made,
            session=session_id or None, turn=turn_id or None, run=turns.current_run(),
        )
