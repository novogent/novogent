"""Bots work only where the workspace's rule says (ADR-031).

The Novogent server writes the rule to `novogent/work-place.json` in the Hermes root every profile
shares, with the installations that have one (`by`), which only the servers read. Without that file
there is no rule. `workspace` refuses a call for a person's own computer. `one` refuses every call that
would run on another computer than the Bot's: another place for commands, a container whose daemon is
elsewhere, a saved machine, a cloud browser, a page reader that fetches from its own servers and an
agent outside the workspace. What cannot be read or told is refused too. The rule judges the place a
call resolves to, not what a command then does. With no rule, only a background command and a helper's call
on a person's computer are refused.

dashboard/work_place_routes.py loads this file by its path to say what the rule would stop, so nothing
here imports a neighbour at the top.
"""

import json
import os
import sys
from pathlib import Path

RULE_FILE = "work-place.json"
ANYWHERE = "people"
WORKSPACE = "workspace"
OWN = "one"

# The places for commands that are on this computer; a container only when its daemon is (`_container`).
HERE = "local"
CONTAINER = "docker"
COMMANDS = frozenset({
    "terminal", "process_manage", "execute_code", "computer_use",
    "read_file", "write_file", "patch", "search_files",
})
# Seeing and ending what an earlier command left running stays possible wherever it runs.
CLEAN_UP = frozenset({"list", "kill"})
BROWSER = "browser_"
OUTSIDE_AGENTS = "a2a_"
PAGE_READER = "web_extract"

# Another installation on this Hermes may have set it, so the text names no workspace.
RULE = "The rule here is that Bots work only on their own computer. "
WORKSPACE_RULE = "The rule here is that Bots work only on the workspace's computers, never on a person's own. "
UNREADABLE = (
    "Novogent could not read this workspace's rule on where Bots work, so nothing that could reach "
    "another computer runs. Tell the person an owner needs to look at it."
)
UNKNOWN = "Novogent could not tell where this would run, so it did not run."
# The desktop app ends everything a command started once that command is over.
NO_BACKGROUND = (
    "Nothing keeps running in the background on a person's computer, so this did not run. Run it "
    "without `background`, or on your own computer."
)
# Hermes lets a helper run on after the turn that started it, and only that turn may use the computer.
NO_HELPER = (
    "A helper gets no person's computer, so this did not run. Say in your result what has to run "
    "there: the Bot that started you can do it in its own turn."
)
STAY = " Do not look for a way around it: say what could not be done."

TAG = "novogent-work-place"
TOLD = (
    "The rule here is that you work only on your own computer, in the place your commands "
    "already run. Do not use, set up or propose another computer, a cloud browser or a remote "
    "sandbox. A call that would run elsewhere is refused. Only an owner changes this, on their own device."
)
TOLD_WORKSPACE = (
    "The rule here is that you work only on the workspace's computers. Do not use or ask for a "
    "person's own computer. A call that would run there is refused. Only an owner changes this, on "
    "their own device."
)
LIFTED = "The rule on which computers you work no longer applies."


def rule(root: Path) -> str:
    """The rule in force; raises when the file does not say, which its readers take as a refusal."""
    try:
        record = json.loads((root / "novogent" / RULE_FILE).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return ANYWHERE
    value = record.get("value") if isinstance(record, dict) else None
    if value not in (ANYWHERE, WORKSPACE, OWN):
        raise ValueError("Unknown rule on where Bots work")
    return value


def _container() -> str | None:
    """Why the container runtime is not known to be on this computer; None when it is."""
    from terminal_backends.docker import docker_runtime_name, find_docker
    from terminal_backends.remote_common import run_capture

    runtime = find_docker()
    if not runtime:
        return "Its container runtime was not found."
    if docker_runtime_name(runtime) == "Podman":
        # Outside Linux it always runs in a virtual machine it reaches over a connection.
        if not sys.platform.startswith("linux"):
            return "Its containers run in another machine."
        asked = run_capture([runtime, "info", "--format", "{{.Host.ServiceIsRemote}}"], timeout=10)
        return None if asked.returncode == 0 and asked.stdout.strip() == "false" else (
            "Its containers are not known to run on this computer."
        )
    # The context in use, with DOCKER_HOST and DOCKER_CONTEXT applied as the runtime itself applies them.
    asked = run_capture(
        [runtime, "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], timeout=10
    )
    local = asked.stdout.strip().startswith(("unix://", "npipe://"))
    return None if asked.returncode == 0 and local else (
        "Its containers are not known to run on this computer."
    )


def elsewhere(place: str) -> str | None:
    """Why commands in ``place`` do not run on this computer; None when they do."""
    place = place.strip().lower() or HERE
    if place == HERE:
        return None
    return _container() if place == CONTAINER else f"Its commands run in another place ({place})."


def command_place(task_id=None) -> str:
    """The place the running profile's commands resolve to, as Hermes's terminal reads it."""
    from terminal_backends.terminal_scope import enforce_no_refusal, terminal_env
    from tools.terminal_tool import _ensure_terminal_env_bridged, resolve_task_overrides

    _ensure_terminal_env_bridged()
    enforce_no_refusal()
    chosen = resolve_task_overrides(task_id).get("env_type") if task_id else None
    return str(chosen or terminal_env("TERMINAL_ENV", HERE))


def outside_browser() -> str | None:
    """Why the running profile's browser is not on this computer; None when it is."""
    from browser.session_cdp import get_cdp_override_raw
    from browser.session_cloud import browser_section, get_cloud_provider
    from tools.browser_use_cli import is_legacy_browser_use_cloud_config

    # Hermes picks a provider by itself when it finds a key for one. With no provider named, its
    # browser tool can still start a cloud browser of its own from that key.
    if get_cloud_provider() is not None or is_legacy_browser_use_cloud_config(browser_section()):
        return "Its browser runs in the cloud."
    if get_cdp_override_raw() or any(os.environ.get(name) for name in ("BU_CDP_WS", "BU_CDP_URL", "BU_AUTOSPAWN")):
        # An address on this computer can be the near end of a tunnel.
        return "Its browser is one Hermes connects to, not its own."
    return None


def _on_device(tool_name: str, args: dict) -> bool:
    """Whether Hermes would send this call to the computer its `device` names."""
    if args.get("device") in (None, "", "agent"):
        return False
    from tools.registry import registry
    from tools.user_device.descriptor import DEVICE_TOOL_NAMES

    if tool_name in DEVICE_TOOL_NAMES or tool_name in COMMANDS:
        return True
    # A plugin's or a tool server's own `device` argument is its own business.
    entry = registry.get_entry(tool_name)
    return entry is None or registry.is_builtin(entry)


def reason(tool_name: str, args: dict, task_id=None) -> str | None:
    """Why this call would not run on the Bot's own computer; None when it does."""
    if _on_device(tool_name, args):
        return "It names another computer. Leave `device` out."
    if tool_name.startswith(OUTSIDE_AGENTS):
        return "It reaches an agent outside this workspace."
    if tool_name == PAGE_READER:
        return "A service would open the page from its own servers. Open it in your own browser."
    browses = tool_name.startswith(BROWSER)
    if not browses and tool_name not in COMMANDS:
        return None
    if tool_name == "process_manage" and args.get("action") in CLEAN_UP:
        return None
    away = elsewhere(command_place(task_id))
    return away or (outside_browser() if browses else None)


def _helper() -> bool:
    """Whether a helper another turn started makes this call; one that cannot be told counts as one."""
    try:
        from agent.delegation_context import is_delegated_child_process_context

        return is_delegated_child_process_context()
    except Exception:
        return True


def _gated(tool_name: str, args) -> bool:
    return (
        tool_name in COMMANDS
        or tool_name == PAGE_READER
        or tool_name.startswith((BROWSER, OUTSIDE_AGENTS))
        or (isinstance(args, dict) and "device" in args)
    )


def check(root: Path, tool_name: str, args, task_id=None) -> dict | None:
    """The `pre_tool_call` verdict. Hermes lets a call through when a hook raises, so nothing raises."""
    if not _gated(tool_name, args):
        return None
    try:
        value = rule(root)
    except Exception:
        return {"action": "block", "message": UNREADABLE}
    own = value == OWN
    try:
        from . import arguments

        given = arguments.as_run(tool_name, args)
        person = given.get("device") == "user" and _on_device(tool_name, given)
        if value == ANYWHERE:
            if not person:
                return None
            if _helper():
                return {"action": "block", "message": NO_HELPER}
            return {"action": "block", "message": NO_BACKGROUND} if given.get("background") else None
        if own:
            why = reason(tool_name, given, task_id)
        else:
            why = "It names a person's computer. Leave `device` out." if person else None
    except Exception:
        if value == ANYWHERE:
            return {"action": "block", "message": UNKNOWN} if _helper() else None
        why = UNKNOWN
    return {"action": "block", "message": f"{RULE if own else WORKSPACE_RULE}{why}{STAY}"} if why else None


def gate(tool_name="", args=None, task_id="", **_kwargs):
    """`pre_tool_call`: refuses what would run on another computer while the rule stands."""
    try:
        from . import company

        root = company._root()
    except Exception:
        return {"action": "block", "message": UNREADABLE} if _gated(tool_name, args) else None
    return check(root, tool_name, args, task_id or None)


def tell(conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: says the rule in the conversation once, and once more when it is lifted."""
    from . import company, notes

    try:
        value = rule(company._root())
    except Exception:
        # The gate refuses while the rule cannot be read, and says so at the call.
        return None
    if value == ANYWHERE and notes.held_version(TAG, conversation_history) is None:
        return None
    text = {OWN: TOLD, WORKSPACE: TOLD_WORKSPACE}.get(value, LIFTED)
    return notes.due(TAG, text, conversation_history, turn_id)


def survey(read_place) -> dict:
    """What the rule would stop for the bound profile; None in a field that could not be told."""

    def told(read):
        try:
            return read()
        except Exception:
            return None

    place = told(read_place)
    return {
        "place": place,
        "commands": None if place is None else told(lambda: elsewhere(place) is not None),
        "browser": told(lambda: outside_browser() is not None),
    }
