"""Novogent's Hermes plugin: backend routes (dashboard/plugin_api.py) and the tools Bots use."""

from . import actions, api, approvals, bots, budget, changes, chat, company, computer, events, facts, fence, group, guide, meetings, reactions, replies, sends, snapshots, style, teammates, voice
from . import apart, authority, connections, messages, never, notes, onboarding, own_notes, plans_only, reach, readings, rules, run_notes, scan_requests, secret_requests, settings_offers, sign_ins, sources, standing, trial, turns, work, work_place


def register(ctx):
    """Hermes calls this when the plugin loads."""
    ctx.register_tool(
        name="set_up_bot",
        toolset="novogent",
        schema=bots.SET_UP_BOT,
        handler=bots.set_up_bot,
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
    for schema, handler in (
        (reactions.REACT_WITH_EMOJI, reactions.react_with_emoji),
        (api.FIND_NOVOGENT_ACTION, api.find_novogent_action),
        (api.RUN_NOVOGENT_ACTION, api.run_novogent_action),
        (secret_requests.REQUEST_SECRET, secret_requests.request_secret),
        (scan_requests.REQUEST_SCAN, scan_requests.request_scan),
        (settings_offers.OFFER_SETTINGS, settings_offers.offer_settings),
        (company.RECORD_DECISION, company.record_decision),
        (company.ESCALATE, company.escalate),
        (company.ASK_REVIEW, company.ask_review),
        (company.FIND_PRECEDENT, company.find_precedent),
        (company.REPORT_METRIC, company.report_metric),
        (company.ASSIGN_WORK, company.assign_work),
        (company.PUBLISH_REPORT, company.publish_report),
        (company.RAISE_CARD, company.raise_card),
        (company.UPDATE_DIRECTORY, company.update_directory),
        (replies.CHECK_REPLY, replies.check_reply),
    ):
        ctx.register_tool(name=schema["name"], toolset="novogent", schema=schema, handler=handler)
    # Always there: Hermes freezes a conversation's tools, so one that came with a Bot's second person
    # would never reach the conversations it already has.
    ctx.register_tool(
        name=own_notes.KEEP_NOTES["name"],
        toolset="novogent",
        schema=own_notes.KEEP_NOTES,
        handler=own_notes.keeping(ctx.get_config),
    )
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
    # The plugin's one skill, which the Novogent server keeps among the skills every session loads.
    front, _body = guide.read()
    ctx.register_skill(guide.NAME, guide.SKILL_MD, front.get("description", ""), front)
    ctx.register_hook("pre_llm_call", authority.gate)
    ctx.register_hook("pre_tool_call", authority.gate)
    # A stop can arrive after the turn starts, before its next tool call.
    ctx.register_hook("pre_llm_call", budget.gate)
    ctx.register_hook("pre_tool_call", budget.gate)
    # A change to the sections above reaches a chat whose prompt Hermes kept as it was.
    ctx.register_hook(
        "pre_llm_call", standing.telling(lambda: ctx.get_config(style.KEY), ctx.in_delegated_child)
    )
    # The guide reaches the sessions whose prompt does not hold it: a routine's, and a running chat's.
    ctx.register_hook("pre_llm_call", guide.telling(ctx.in_delegated_child))
    # The company as it stands reaches every session, a routine's and a board task's included.
    ctx.register_hook("pre_llm_call", facts.tell)
    # So do the working rules of the people it works for, each turn's own.
    ctx.register_hook("pre_llm_call", rules.telling(ctx.in_delegated_child))
    # What the Bot noted for a person reaches that person's own conversations with it.
    ctx.register_hook("pre_llm_call", own_notes.telling(ctx.get_config))
    # Where the owner's setup stands, or that a person is new here, reaches their own conversations.
    ctx.register_hook("pre_llm_call", onboarding.telling(ctx.in_delegated_child))
    # How Novogent's chat reads reaches the conversations people have there.
    ctx.register_hook("pre_llm_call", chat.tell)
    # Which group this is and how its members keep its notes.
    ctx.register_hook("pre_llm_call", group.tell)
    # A member a person stopped, skipped or quieted passes, and later reads what it missed.
    ctx.register_hook("pre_llm_call", group.gate)
    ctx.register_hook("pre_llm_call", group.missed)
    # A file of a skill the Bot read and a summary took out is named to it, to be read again.
    ctx.register_hook("post_tool_call", readings.remember)
    ctx.register_hook("post_compaction", readings.moved)
    ctx.register_hook("pre_llm_call", readings.tell)
    # Every request a tool sends the server names the turn it runs in.
    ctx.register_middleware("tool_execution", turns.tool_call)
    # While only plans may be used, a request a service bills on its own is not sent.
    ctx.register_middleware("llm_request", plans_only.gate)
    ctx.register_middleware("llm_request", group.cut)
    ctx.register_middleware("llm_request", readings.watch)
    # What the conversation holds, against which `sends.gate` checks what a send names.
    ctx.register_middleware("llm_request", sources.watch)
    ctx.register_hook("post_compaction", sources.moved)
    # A note that a summary takes out while the turn still runs goes back into the turn's requests.
    ctx.register_middleware("llm_request", notes.keep)
    # A routine's run hears when it was due if it is late, and how to read its last report.
    ctx.register_hook("pre_llm_call", run_notes.tell)
    # A routine that runs only after changes does not count its own work as one.
    ctx.register_hook("post_tool_call", changes.note)
    ctx.register_hook("on_session_end", changes.finish)
    # What came in for a routine that starts by itself counts as seen once its run went well.
    ctx.register_hook("on_session_end", events.finish)
    # The person's reactions since the Bot's last turn reach it with the next message.
    ctx.register_hook("pre_llm_call", reactions.announce)
    # What the Bot's last reply could not show in the chat reaches it before its next turn.
    ctx.register_hook("pre_llm_call", replies.check)
    # What the company said Bots never do is refused before any other gate would hold it for a person.
    ctx.register_hook("pre_tool_call", never.gate)
    # A trial of a routine reads as usual; what it would send or change is held for the person to see.
    ctx.register_hook("pre_tool_call", trial.gate)
    # A run that reads a person's mail by itself only looks, whatever the mail says.
    ctx.register_hook("pre_llm_call", fence.begin)
    ctx.register_hook("pre_tool_call", fence.gate)
    ctx.register_hook("post_tool_call", fence.note)
    # A send to someone outside the company waits as a draft while the policy holds sends.
    ctx.register_hook("pre_tool_call", sends.gate)
    ctx.register_hook("pre_tool_call", sources.gate)
    # A routine or card made with Hermes's own tools runs for the person behind the turn.
    ctx.register_hook("pre_tool_call", work.gate)
    ctx.register_hook("post_tool_call", work.record)
    # A message to another Bot needs the owner's link and a person who may talk with that Bot.
    ctx.register_hook("pre_tool_call", messages.gate)
    ctx.register_hook("post_tool_call", messages.record)
    # A call is joined only by the command below, which tells the people in it before it listens.
    ctx.register_hook("pre_tool_call", meetings.gate)
    ctx.register_cli_command(
        name=meetings.COMMAND,
        help="Take notes in one video call, for the Novogent server",
        setup_fn=meetings.setup,
        handler_fn=meetings.command,
    )
    # A connection is a web address, never a program Hermes would start on the server.
    ctx.register_hook("pre_tool_call", connections.gate)
    # What one person said to a Bot several people work with stays out of the others' sessions.
    ctx.register_hook("pre_tool_call", apart.gate(ctx.get_config))
    # What an owner turned off in conversations stays closed there and open to routines and cards.
    ctx.register_hook("pre_tool_call", reach.gate(ctx.get_config))
    # While the workspace keeps Bots on their own computer, nothing they call runs on another one.
    ctx.register_hook("pre_llm_call", work_place.tell)
    ctx.register_hook("pre_tool_call", work_place.gate)
    # A Bot's browser and screen tools act on its own screen, never on the desktop of the machine.
    ctx.register_hook("pre_tool_call", computer.own_screen)
    # A sign-out a person asked for while the browser was off is done before the Bot sees a page again.
    ctx.register_hook("pre_tool_call", sign_ins.gate)
    ctx.register_hook("post_tool_call", sign_ins.note)
    # A chat's undo covers every file a Bot changes below its working folder.
    ctx.register_hook("pre_tool_call", snapshots.hold_working_folder)
    # Each tool call Hermes ran reaches the Bot's actions page.
    ctx.register_hook("post_tool_call", actions.record)
    # A card's run says which step it is on and which comments reached it.
    ctx.register_hook("on_tool_start", actions.begin)
    ctx.register_hook("on_steer_drained", actions.heard)
    # The gateway exposes the pending ID only before it settles the approval.
    ctx.register_hook("pre_approval_request", approvals.remember)
    ctx.register_hook("post_approval_response", approvals.record)
    # A recording Novogent sends is heard in the language of the person who said it.
    ctx.register_hook("pre_transcription", voice.language)
