"""A trial run of a routine: it reads as usual, and every message and every change is held.

The Novogent server copies the routine to a Hermes job named with `MARK`, runs it once and reads the
held calls back from the run's own session (`packages/hermes/src/routine-trials.ts`). This
`pre_tool_call` hook holds them. A tool nobody placed here counts as a change. Commands, code, the
browser and helpers can do anything unseen, so a trial does not run them and says so.
"""

import re

from . import sends

# The same words as in packages/hermes/src/routine-trials.ts, which reads the held calls by them.
MARK = "[novogent:trial:"
SEND = "Held in the trial: this message was not sent."
CHANGE = "Held in the trial: this changed nothing."
UNTRIED = "Not tried in the trial: commands, code, the browser and helpers are off here."

GO_ON = (
    " The person sees what it would have done. Go on as if it had worked, make the call only once, "
    "and write your result as in a real run."
)
WITHOUT = " Do not look for another way. Do the rest of the work, and say in your result what is missing."

READS = frozenset({
    "web_search", "web_extract", "x_search", "session_search", "skill_view", "skills_list",
    "vision_analyze", "video_analyze", "video_read", "read_file", "search_files", "todo_list",
    "clarify", "check_reply",
    # The call inside a bridge passes this gate by its own name.
    "tool_search", "tool_describe", "tool_call",
    "kanban_show", "kanban_list", "kanban_attachments",
    "memory_search", "memory_ask", "memory_sessions", "memory_read_session",
    "find_precedent", "find_novogent_action",
})
# A teammate reads what these carry: Novogent's tool in a routine, Hermes's in a Bot Chat.
TEAMMATES = frozenset({"ask_teammate", "message_agent"})
UNSEEN = frozenset({"terminal", "process", "process_manage", "execute_code", "computer_use", "delegate_task"})

# The words by which a connection's tool only reads, and those beside which it does more.
LOOKS = frozenset("get list search find read fetch view show count lookup retrieve".split())
DOES = sends.SENDS | sends.POSTS | sends.MAKES | frozenset(
    "update edit set put patch delete remove clear archive unarchive mark move copy rename replace "
    "upload import insert append upsert merge close open start stop run execute trigger approve "
    "reject accept decline cancel complete assign subscribe unsubscribe watch enable disable "
    "pay charge refund publish share save sync trash restore book order".split()
)
# These name nothing a tool could look at, so they change something wherever they stand.
ALWAYS = frozenset("replace delete remove update insert append upsert rename".split())

# The last part of the names of Novogent's own actions that only read.
READING_ACTIONS = frozenset(
    "all audit calls card catalog chart choices decision decisions facts get history list options "
    "overview policy recentRuns runs scorecard search searchFacts state status summary usage "
    "workCost workUsage".split()
)


def on() -> bool:
    """Whether the call belongs to a trial. A helper has no run of its own, and a trial starts none."""
    try:
        from cron.execution_identity import current_cron_execution

        execution = current_cron_execution()
    except Exception:
        return False  # The other gates ask this too, and must go on for every other call.
    return execution is not None and str(execution.job_name).startswith(MARK)


def _connection_reads(tool_name: str) -> bool:
    kind, _, rest = tool_name.partition("__")
    server, _, tool = rest.partition("__")
    if kind == "mcp":
        try:
            from tools.mcp.policy import _tool_is_read_only

            if _tool_is_read_only(server, tool):
                return True
        except Exception:
            pass  # Its name decides then.
    spaced = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", tool or rest)
    words = [word for word in re.split(r"[^a-z0-9]+", spaced.lower()) if word]
    first = next((at for at, word in enumerate(words) if word in LOOKS | DOES), None)
    if first is None or words[first] in DOES:
        return False
    # "get_order" only reads; "get_or_create", "fetch_and_mark" and "find_replace" do not.
    rest_of = set(words[first + 1:])
    return not (ALWAYS & rest_of or ({"and", "or"} & rest_of and DOES & rest_of))


def reads(tool_name: str, args: dict) -> bool:
    """Whether the call only reads. A tool nobody placed here does not."""
    if tool_name in READS:
        return True
    if tool_name == "cronjob_manage":
        return str(args.get("action") or "").strip().lower() == "list"
    if tool_name == "run_novogent_action":
        name = args.get("action")
        return isinstance(name, str) and name.rsplit(".", 1)[-1] in READING_ACTIONS
    return tool_name.startswith(sends.CONNECTED) and _connection_reads(tool_name)


def verdict(tool_name: str, args: dict) -> str | None:
    """What a trial answers the call with; None for one that only reads."""
    if tool_name in UNSEEN or tool_name.startswith("browser"):
        return UNTRIED + WITHOUT
    if sends.is_send(tool_name, args) or tool_name in TEAMMATES:
        return SEND + GO_ON
    return None if reads(tool_name, args) else CHANGE + GO_ON


def holds(tool_name: str, args) -> bool:
    """Whether a trial holds the call, so that no other gate records it as work to come."""
    return on() and verdict(tool_name, args if isinstance(args, dict) else {}) is not None


def gate(tool_name="", args=None, **_kwargs):
    """Hermes's `pre_tool_call`. Hermes runs a call whose hook raises, so a trial blocks it instead."""
    if not on():
        return None
    try:
        message = verdict(tool_name, args if isinstance(args, dict) else {})
    except Exception:
        message = CHANGE + GO_ON
    return {"action": "block", "message": message} if message else None
