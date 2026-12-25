"""Which turn a call belongs to, and the routine or board card Hermes started that turn for.

The Novogent server gives a Bot the rights of the person behind its turn. It learns the turn from
what Hermes hands the hooks and the tool middleware here, never from what the model writes.
"""

import os

from . import channel

# The tools whose effect depends on who stands behind the turn; the server ties the turn to the
# message that started it before one of them runs.
ACTING = frozenset({
    "find_novogent_action",
    "run_novogent_action",
    "request_secret",
    "request_scan",
    "offer_settings",
    "assign_work",
    "ask_teammate",
    "message_agent",
    "find_precedent",
    "cronjob_manage",
    "kanban_attach",
    "kanban_attach_url",
    "kanban_attachments",
    "kanban_block",
    "kanban_comment",
    "kanban_complete",
    "kanban_create",
    "kanban_heartbeat",
    "kanban_link",
    "kanban_list",
    "kanban_request_changes",
    "kanban_request_review",
    "kanban_schedule",
    "kanban_show",
    "kanban_unblock",
    "record_decision",
    "escalate",
    "ask_review",
    "ask_to_take_over",
    "raise_card",
    "set_up_bot",
    "update_directory",
    "report_metric",
    "publish_report",
    "skill_manage",
    "memory_search",
    "memory_save",
    "memory_share",
    "memory_update",
    "memory_forget",
    "memory_ask",
})


def current_run() -> dict | None:
    """The routine or card the turn was started for; None for a chat's turn and a helper's."""
    from cron.execution_identity import current_cron_execution

    execution = current_cron_execution()
    if execution:
        return {"kind": "routine", "id": execution.job_id}
    card = (os.environ.get("HERMES_KANBAN_TASK") or "").strip()
    if not card:
        return None
    from agent.delegation_context import is_dispatcher_owned_worker_context

    return {"kind": "card", "id": card} if is_dispatcher_owned_worker_context() else None


def tool_call(tool_name, args, next_call, session_id="", turn_id="", tool_call_id="", **kwargs):
    """Hermes's `tool_execution` middleware: every request the tool sends names its turn."""
    token = channel.CALL.set((session_id or None, turn_id or None, current_run()))
    try:
        return channel.decision_call(
            tool_name, args, next_call,
            session_id=session_id, turn_id=turn_id, tool_call_id=tool_call_id, **kwargs,
        )
    finally:
        channel.CALL.reset(token)
