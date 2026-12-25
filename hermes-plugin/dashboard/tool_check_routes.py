"""Whether a Bot's tools can run on this machine, and the switch of its routines.

Hermes's toolset list says a toolset is configured when its service needs nothing more, also for one
whose program or screen this machine lacks. The Bot's own tool list is built from each tool's check, so
`check` runs those. Its answer names only the toolsets whose check looks at the machine and the profile:
others (cronjob, kanban) look at the running session, which this process does not have.

Hermes's switch writes the list of the chats. `routines` makes the routines' list agree with it, which
matters for the toolsets Hermes leaves off by default (video) and for a routines list saved before.
"""

import asyncio
import contextlib
import os
import sys

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

ON_THE_MACHINE = (
    "terminal", "code_execution", "file", "browser", "computer_use", "web", "vision", "video",
    "image_gen", "video_gen", "x_search", "tts",
)
ROUTINES = "cron"


class Asked(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)


class Checked(Asked):
    # The one toolset to explain; its screen check starts a program, so a list does without it.
    explain: str | None = Field(default=None, max_length=128)


class Switched(Asked):
    name: str = Field(min_length=1, max_length=128)
    enabled: bool


def _in_profile(profile: str, run):
    from hermes_cli.web_routers._common import _config_profile_scope

    with _config_profile_scope(profile, named=True):
        return run()


def _headless() -> bool:
    """A Linux machine without a desktop, where the Bot's own screen starts at its first use."""
    return sys.platform.startswith("linux") and not (
        os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")
    )


def _own_screen() -> str | None:
    """Why the Bot can have no screen on a machine without a desktop; None when it can."""
    if not _headless():
        return None
    from bots.desktop import placement, runtime

    if placement.resolve().where != placement.GATEWAY or not runtime.missing_binaries():
        return None
    if runtime.installable():
        return "The Bot's own screen is not set up on this server. computer.status says how."
    return (
        "This server has no screen, and its image cannot add one. An owner starts Novogent from the "
        "image with a desktop (HERMES_IMAGE in deploy/README.md)."
    )


def _computer() -> str | None:
    from tools.computer_use.permissions import computer_use_status

    status = computer_use_status()
    if not status["platform_supported"]:
        return "Hermes cannot work a screen on this operating system."
    if not status["installed"]:
        return "Its program is not installed on this server."
    # Without a desktop the driver fails its own test until the Bot's screen runs.
    if status["ready"] is not False or _headless():
        return None
    if status["can_grant"]:
        return "A person allows Accessibility and Screen Recording for CuaDriver in the settings of this Mac."
    return status["error"] or "Its program does not work on this server as it is."


def _why(name: str, runs: bool) -> str | None:
    if name == "computer_use":
        return _own_screen() or _computer()
    if runs:
        return None
    if name == "terminal":
        from terminal_backends.backends import terminal_backend_unavailable_reason

        return terminal_backend_unavailable_reason()
    return None


def _check(asked: Checked) -> dict:
    def run() -> dict:
        from agent.tool_snapshot import reprobe_tool_availability
        from tools.schemas import check_tool_availability

        if asked.explain:
            # Asked right after a switch or an install, so an answer kept from before would be wrong.
            reprobe_tool_availability()
        available, missing = check_tool_availability(quiet=True)
        runs = {name: True for name in available if name in ON_THE_MACHINE}
        runs.update({row["name"]: False for row in missing if row["name"] in ON_THE_MACHINE})
        why = None
        if asked.explain in runs:
            why = _why(asked.explain, runs[asked.explain])
            if why:
                runs[asked.explain] = False
        elif "computer_use" in runs:
            with contextlib.suppress(Exception):
                if _own_screen():
                    runs["computer_use"] = False
        return {"runs": runs, "why": why}

    return _in_profile(asked.profile, run)


def _routines(asked: Switched) -> bool:
    from hermes_cli.config import load_config
    from hermes_cli.config_backend import CONFIG_MUTATION_LOCK
    from hermes_cli.tools_config import (
        _CONFIG_ONLY_TOOLSETS, _save_platform_tools, _toolset_configuration_platform)
    from tools.toolsets import _get_platform_tools

    def run() -> bool:
        with CONFIG_MUTATION_LOCK:
            config = load_config()
            # Its own setting, or a toolset of one messaging app: nothing here is the routines'.
            if asked.name in _CONFIG_ONLY_TOOLSETS or _toolset_configuration_platform(asked.name) != "cli":
                return False
            saved = (config.get("platform_toolsets") or {}).get(ROUTINES)
            # Saving the list would drop this mark and give the routines every connection.
            if isinstance(saved, list) and "no_mcp" in saved:
                return False
            on = set(_get_platform_tools(config, ROUTINES, include_default_mcp_servers=False))
            if (asked.name in on) == asked.enabled:
                return False
            (on.add if asked.enabled else on.discard)(asked.name)
            _save_platform_tools(config, ROUTINES, on)
            return True

    return _in_profile(asked.profile, run)


@router.post("/tools/check")
async def check(asked: Checked) -> dict:
    return await asyncio.to_thread(_check, asked)


@router.post("/tools/routines")
async def routines(asked: Switched) -> dict:
    return {"changed": await asyncio.to_thread(_routines, asked)}
