"""Novogent's Hermes plugin: backend routes (dashboard/plugin_api.py) and the tools Bots use."""

from pathlib import Path

import hermes_yaml

from . import actions, api, approvals, bots, budget, chat, company, computer, facts, reactions, replies, sends, snapshots, style, teammates, voice
from . import scan_requests, secret_requests, standing

# Read-only skills a Bot loads as `novogent:<name>`; the prompt sections name them, the details stay here.
SKILLS = Path(__file__).resolve().parent / "skills"
SKILL_NAMES = ("chat-output", "extend", "handbook", "setup")


def skill_frontmatter(skill_md: Path) -> dict:
    """A SKILL.md's front matter, which Hermes reads for the index line and where the skill shows."""
    text = skill_md.read_text(encoding="utf-8")
    end = text.index("\n---\n", 3)
    return hermes_yaml.safe_load(text[3:end]) or {}


def register(ctx):
    """Hermes calls this when the plugin loads."""
    ctx.register_tool(
        name="set_up_bot",
        toolset="novogent",
        schema=bots.SET_UP_BOT,
        handler=bots.setting_up(lambda chosen: ctx.set_config(style.KEY, chosen)),
    )
    ctx.register_tool(
        name="ask_to_take_over",
        toolset="novogent",
        schema=computer.ASK_TO_TAKE_OVER,
        handler=computer.ask_to_take_over,
    )
    ctx.register_tool(
        name="ask_teammate",
        toolset="novogent",
        schema=teammates.ASK_TEAMMATE,
        handler=teammates.ask_teammate,
    )
        (replies.CHECK_REPLY, replies.check_reply),
    for schema, handler in (
        (reactions.REACT_WITH_EMOJI, reactions.react_with_emoji),
        (api.FIND_NOVOGENT_ACTION, api.find_novogent_action),
        (api.RUN_NOVOGENT_ACTION, api.run_novogent_action),
        (secret_requests.REQUEST_SECRET, secret_requests.request_secret),
        (scan_requests.REQUEST_SCAN, scan_requests.request_scan),
        (company.RECORD_DECISION, company.record_decision),
        (company.ESCALATE, company.escalate),
        (company.ASK_REVIEW, company.ask_review),
        (company.FIND_PRECEDENT, company.find_precedent),
        (company.REPORT_METRIC, company.report_metric),
        (company.ASSIGN_WORK, company.assign_work),
        (company.PUBLISH_REPORT, company.publish_report),
        (company.RAISE_CARD, company.raise_card),
        (company.UPDATE_DIRECTORY, company.update_directory),
    ):
        ctx.register_tool(name=schema["name"], toolset="novogent", schema=schema, handler=handler)
    # The system prompt holds what stays: how the Bot answers, how it works with people and the policy.
    # What changes, or belongs to one surface only, is told in the conversation by the hooks below.
    ctx.register_system_prompt_section(
        style.SECTION, lambda _session: style.render(ctx.get_config(style.KEY)), max_chars=style.MAX_CHARS
    )
    ctx.register_system_prompt_section(
        company.CONDUCT_SECTION, company.conduct_section, max_chars=company.CONDUCT_MAX_CHARS
    )
    ctx.register_system_prompt_section(
        company.POLICY_SECTION, company.policy_section, max_chars=company.POLICY_MAX_CHARS
    )
    for name in SKILL_NAMES:
        skill_md = SKILLS / name / "SKILL.md"
        front = skill_frontmatter(skill_md)
        ctx.register_skill(name, skill_md, front.get("description", ""), front)
    # A Bot its budget stopped takes no turn, whatever started it.
    ctx.register_hook("pre_llm_call", budget.gate)
    # A change to the sections above reaches a chat whose prompt Hermes kept as it was.
    ctx.register_hook(
        "pre_llm_call", standing.telling(lambda: ctx.get_config(style.KEY), ctx.in_delegated_child)
    )
    # The company as it stands reaches every session, a routine's and a board task's included.
    ctx.register_hook("pre_llm_call", facts.tell)
    # How Novogent's chat reads reaches the conversations people have there.
    ctx.register_hook("pre_llm_call", chat.tell)
    # The person's reactions since the Bot's last turn reach it with the next message.
    ctx.register_hook("pre_llm_call", reactions.announce)
    # What the Bot's last reply could not show in the chat reaches it before its next turn.
    ctx.register_hook("pre_llm_call", replies.check)
    # A send to someone outside the company waits as a draft while the policy holds sends.
    ctx.register_hook("pre_tool_call", sends.gate)
    # A Bot's browser and screen tools act on its own screen, never on the desktop of the machine.
    ctx.register_hook("pre_tool_call", computer.own_screen)
    # A chat's undo covers every file a Bot changes below its working folder.
    ctx.register_hook("pre_tool_call", snapshots.hold_working_folder)
    # Each tool call Hermes ran reaches the Bot's actions page.
    ctx.register_hook("post_tool_call", actions.record)
    # The patterns an `always` approval kept reach the answer it took back on For you.
    ctx.register_hook("post_approval_response", approvals.record)
    # A recording Novogent sends is heard in the language of the person who said it.
    ctx.register_hook("pre_transcription", voice.language)
