"""What a Bot may use in a conversation when an owner turned parts of it off (ADR-029).

A Bot's computer, its signed-in accounts and the working folder are the same for everyone who works
with it. The Novogent server writes the owner's choice to the profile's config
(`packages/hermes/src/reach.ts`) and confirms it before a turn starts. Routines and board cards keep
all three, because someone with the right to give the Bot work set what they do; for the same reason
a conversation with a part off gives no work, to this Bot or another, and adds no words to any. A
tool or a Novogent action this file does not name may reach anything, so it needs all three.
"""

import os
import re
from pathlib import Path

from . import arguments, connections, turns
from .sends import CONNECTED

KEY = "chat_reach"

# A command, a script and the browser read any file and use any sign-in of the machine, the desktop
# app's panes and windows show both, and a new plugin or tool server can do either.
COMPUTER = frozenset({
    "terminal", "process_manage", "execute_code", "computer_use",
    "browser_exec", "browser_cdp", "browser_dialog", "browser_vault",
    "desktop_project", "read_terminal", "close_terminal", "desktop_preview", "drive_preview",
    "annotate_preview", "read_window_below", "manage_catalog", "setup_mcp",
})
ACCOUNTS = frozenset({
    "manage_connections", "discord", "discord_admin",
    "a2a_discover", "a2a_call", "a2a_list", "a2a_history", "a2a_orchestrate",
})
FILES = frozenset({"read_file", "write_file", "patch", "search_files"})
# These read or write a picture, a recording or a video at a web address or in a file.
MEDIA = frozenset({
    "vision_analyze", "video_analyze", "image_generate", "video_generate", "text_to_speech",
    "xai_video_edit", "xai_video_extend",
})
# A helper takes files the call names among its words.
HELPER = "delegate_task"
# These make a card, or have one go on with words or a file from this turn.
WORK = frozenset({
    "assign_work", "kanban_create", "kanban_comment", "kanban_attach", "kanban_attach_url",
    "kanban_link", "kanban_unblock", "kanban_schedule", "kanban_request_changes",
    "kanban_request_review", "kanban_complete",
})
RUN = "run_novogent_action"
ROUTINES = "cronjob_manage"
# These reach none of the three. A helper's own calls and the call a bridge carries pass this gate too.
FREE = frozenset({
    "web_search", "web_extract", "x_search", "clarify", "todo_list", "memory", "session_search",
    "skills_list", "skill_view", "skill_manage", "message_agent", "focus_pane", "react_to_message",
    "gui_tour", "show_tip", "set_theme", "setup_beat", "video_read",
    "tool_search", "tool_describe", "tool_call",
    "kanban_show", "kanban_list", "kanban_attachments", "kanban_block", "kanban_heartbeat",
    "set_up_bot", "record_decision", "escalate", "ask_review", "find_precedent", "report_metric",
    "publish_report", "ask_to_take_over", "ask_teammate", "raise_card",
    "update_directory", "find_novogent_action", "request_secret", "request_scan", "offer_settings",
    "react_with_emoji", "check_reply", "keep_notes",
    "memory_search", "memory_save", "memory_share", "memory_update", "memory_forget", "memory_ask",
    "memory_sessions", "memory_read_session", "memory_consolidate",
})

# An action's name as the server's router spells it. The server trims characters Python's `strip`
# leaves, so any other spelling is refused here instead of being read as an action nobody placed.
ACTION = re.compile(r"[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*")
# Novogent's own actions that need one part, by their whole name or their area.
ACTIONS = {
    "files": "files", "checkpoints": "files", "apps.publish": "files", "apps.files.copy": "files",
    "plans": "files", "plans.apply": "work",
    "connections": "accounts", "passwords": "accounts",
    # Such a connection may be a program that runs beside the Bot, as one `setup_mcp` adds.
    "connections.connect": "computer", "connections.addByAddress": "computer",
    # A person's answer goes to the card it is about, as words its Bot works on.
    "company.answer": "work", "company.answerReview": "work",
    "routines": "work", "waits": "work", "board": "work", "templates.addBot": "work",
    "workPlans": "work", "workKinds": "work", "cardChoices": "work",
}
# The actions that need none. Any other needs all three: it installs or runs a program, makes a Bot,
# changes what this Bot may reach, or is one nobody has placed yet.
FREE_ACTIONS = frozenset(f"{area}.{name}" for area, names in {
    "access": "status",
    "accounts": "overview ways service helpers setHelper setDefault setBackups setKeyOrder setPlanOverage "
                "setPictures addKey removeCredential disconnect signInStart signInPoll signInSubmit "
                "signInCancel probeServer saveServer",
    "actions": "list betweenBots worked",
    "abilities": "tools toolSetup hubSearch hubScan hubInstallState plugins pluginSearch "
                 "pluginInstallState skills skill skillFile setSkill createSkill saveSkill removeSkill "
                 "skillReaders shareSkill setSkillForNewBots skillChanges undoSkillChange",
    "apps": "list get history audience remove problems records.list records.get records.put "
            "records.remove files.list files.remove",
    "backups": "status turnOn turnOff setSchedule previewSchedule setKeep run restorable followRestore",
    "board": "list card",
    "botAccess": "state set",
    "botAdmin": "get update setInstructions setAnswerStyle setStarters reviewCopy reviewFile delete week",
    "bots": "list starters history export stop summarize stopHelper helperSteps processes stopProcess commands control "
            "askFirst setBusyInput",
    "budget": "state usage workUsage workCost set pauseAll resumeAll pauseTeam resume",
    "capabilities": "read",
    "cards": "list rate postpone done restore",
    "colleagues": "people ask sent withdraw",
    "company": "appearance setAppearance setLogo setName policy setPolicy workPlace audit decisions "
               "waiting decision botTools joinBot",
    "following": "list history",
    "goals": "state save mark archive saveProject archiveProject",
    "groups": "eligibility get create history stop continue retry rename setup remove notes saveNotes "
              "undoNotes hold release",
    "hermesSettings": "list",
    "hub": "board",
    "invitations": "list create revoke check",
    "localModels": "overview pause resume cancel use",
    "memory": "service summary host connect addLinkedSpace removeLinkedSpace disconnect setRecall "
              "setTeamLearning model embeddingModels setModel facts searchFacts linkedFacts linkedSearch "
              "saveFact editFact forgetFact changes undoChange list edit forget forgetAll learning "
              "setLearning answerWrite",
    "messaging": "overview setups check turnOff requests people dismiss revoke",
    "models": "options set source follow team setTeam setThinking helpers setHelpers setHelpersCarryOn pin",
    "notifications": "overview remove setDevice update setBot setBotDefault setRoutine",
    "organization": "chart set handOver",
    "people": "list setPermissions setOpen",
    "pins": "list add remove",
    "remoteAccess": "status",
    "repairs": "list checkAgain dismiss",
    "reports": "state report scorecard",
    "roster": "refresh setPrimary search sections.create sections.rename sections.remove "
              "sections.restore sections.file",
    "looks": "list leaveOut",
    "style": "get save addLine",
    "routineOffers": "list offer",
    "routines": "list all runs recentRuns choices hook calls starts readyAccounts remove",
    "rules": "list get save propose remove",
    "settings": "server hermesReach hermesUpdate cancelHermesUpdate keepAwake setKeepAwake configIssues "
                "securityAudit runSecurityAudit about whatsNew markWhatsNew menu setMenu undoMenu "
                "appearance setAppearance setPicture",
    "setup": "state readiness onboarding startOnboarding markStep closeOnboarding finishIntroduction",
    "shared": "people",
    "templates": "catalog role company text views addView sources shares share stop read",
    "topics": "list create branch rename archive pin icons setIcon order",
    "trash": "list restore",
    "transfer": "exportSettings setOwner webhooksLeft",
    "updates": "state check postpone",
    "views": "list history version save remove",
    "waits": "list cancel",
    "workPlans": "get ofCard ofStep stop",
    "workKinds": "list remove",
    "cardChoices": "list",
    "voice": "status choose warm live.status live.choose",
}.items() for name in names.split()) | {"healthCheck"}
# What only takes work away: a switch turned off, a card put aside, Hermes's own words for a routine.
SWITCHES = frozenset({"routines.setOn", "routines.setHookOn"})
ASIDE = frozenset({"blocked", "archived"})
STOPS = frozenset({"list", "pause", "remove", "cancel"})

# Where Hermes keeps what a person sent and what a tool made; the rest is the working folder's.
CACHES = ("cache", "image_cache", "audio_cache", "video_cache", "document_cache",
          "browser_screenshots", "images", "attachments")
STAGED = (".hermes", "attachments")

EVERYTHING = ("computer", "accounts", "files")
NEEDS = {"computer": EVERYTHING, "accounts": ("accounts",), "files": ("files",), "work": EVERYTHING}
WORDS = {"computer": "your computer", "accounts": "your signed-in accounts", "files": "the working folder"}
OFF = (
    "An owner turned off {what} in conversations, so this did not run and no other way to it is "
    "allowed. Do what you can without it, and tell the person which part you could not do. Someone "
    "who may give you work can set it as a routine or a card."
)
NO_WORK = (
    "An owner turned off {what} in conversations, and routines and cards run with everything on, so "
    "from here you make none, change none and add no words to one, for yourself or another Bot. Ask "
    "another Bot with ask_teammate, or tell the person what the work should say: someone who may give "
    "it sets it on the Bot's Routines page or on the board."
)


def _home() -> Path:
    from hermes_constants import get_hermes_home

    return Path(get_hermes_home())


def _in_folder(source) -> bool:
    """Whether an address names a file outside what this conversation was sent or made."""
    if isinstance(source, (list, tuple)):
        return any(_in_folder(each) for each in source)
    if not isinstance(source, str) or not source.strip():
        return False
    source = source.strip()
    if source.startswith(("https://", "http://", "data:")):
        return False
    path = Path(source.removeprefix("file://")).expanduser()
    if not path.is_absolute():
        return path.parts[:2] != STAGED or ".." in path.parts
    path = path.resolve()
    home = _home().resolve()
    if any(path.is_relative_to(home / name) for name in CACHES):
        return False
    return not any(pair == STAGED for pair in zip(path.parts, path.parts[1:]))


def _carried(args: dict) -> list:
    """The files a helper's tasks name."""
    tasks = args.get("tasks") if isinstance(args.get("tasks"), list) else []
    named = [args, *(task for task in tasks if isinstance(task, dict))]
    return [value for each in named if (value := each.get("images"))]


def _action_needs(args: dict) -> str | None:
    """The part a Novogent action needs."""
    name, given = args.get("action"), args.get("input")
    if not isinstance(name, str) or not ACTION.fullmatch(name):
        return "computer"
    if name in FREE_ACTIONS:
        return None
    if isinstance(given, dict):
        if name in SWITCHES and given.get("on") is False:
            return None
        if name == "board.move" and given.get("to") in ASIDE:
            return None
    return ACTIONS.get(name) or ACTIONS.get(name.split(".", 1)[0], "computer")


def _on_persons_computer(tool_name: str, args: dict) -> bool:
    """Whether Hermes runs the call on the person's own computer, or refuses it, but never here."""
    from tools.user_device.descriptor import DEVICE_TOOL_NAMES

    return args.get("device") == "user" and tool_name in DEVICE_TOOL_NAMES


def uses(tool_name: str, args) -> str | None:
    """The part a call needs, or None for a call that needs none."""
    args = arguments.as_run(tool_name, args)
    # The person allows that computer themselves (ADR-031); the parts here are the Bot's own.
    if _on_persons_computer(tool_name, args):
        return None
    if tool_name == connections.TOOL and connections.runs_program(args):
        return "computer"
    if tool_name in ACCOUNTS or tool_name.startswith(CONNECTED):
        return "accounts"
    if tool_name in FILES:
        return "files"
    if tool_name in MEDIA:
        named = [value for key, value in args.items() if key.endswith(("_url", "_urls", "_path"))]
        return "files" if _in_folder(named) else None
    if tool_name == HELPER:
        return "files" if _in_folder(_carried(args)) else None
    if tool_name == RUN:
        return _action_needs(args)
    if tool_name == ROUTINES:
        return None if str(args.get("action") or "").strip().lower() in STOPS else "work"
    if tool_name in WORK:
        return "work"
    return None if tool_name in FREE else "computer"


def gate(get_config):
    """Hermes's `pre_tool_call`; a choice that cannot be read counts as everything turned off."""

    def check(tool_name="", args=None, **_kwargs):
        # A card's helper has no run of its own, but its whole process works on the card.
        if tool_name in FREE or os.environ.get("HERMES_KANBAN_TASK") or turns.current_run():
            return None
        try:
            reach = get_config(KEY)
            if reach is None:
                return None
            on = [each for each in EVERYTHING if reach.get(each) is True]
        except Exception:
            on = []
        try:
            part = uses(tool_name, args)
        except Exception:
            part = "computer"
        off = [each for each in NEEDS[part] if each not in on] if part else []
        if not off:
            return None
        message = NO_WORK if part == "work" else OFF
        return {"action": "block", "message": message.format(what=" and ".join(WORDS[each] for each in off))}

    return check
