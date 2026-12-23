"""What the rule "Bots work only on their own computer" would stop on this Hermes (ADR-031).

The server shows it before an owner turns the rule on. The answer comes from the functions the gate
itself uses (work_place.py), so the page and the gate cannot disagree about a place or a browser.
"""

import asyncio
import importlib.util
import os
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

_spec = importlib.util.spec_from_file_location(
    "novogent_plugin_work_place", Path(__file__).resolve().parent.parent / "work_place.py"
)
work_place = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(work_place)

PROXIES = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY")


class Survey(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profiles: list[str] = Field(max_length=1000)


def _of(profile: str) -> dict:
    from hermes_cli.plugins_discovery import _get_enabled_plugins
    from hermes_cli.web_routers._common import _config_profile_scope
    from hermes_constants import get_hermes_home
    from terminal_backends.terminal_scope import build_profile_terminal_scope
    from tui_gateway.launch_profile_policy import launch_terminal_env

    def place() -> str:
        # The launch profile's place can be set in the environment alone, which no file repeats.
        overlay = None if scoped else launch_terminal_env()
        policy = build_profile_terminal_scope(get_hermes_home(), env_overlay=overlay)
        return str(policy.get("TERMINAL_ENV") or work_place.HERE)

    with _config_profile_scope(profile, named=True) as scoped:
        # Hermes runs the gate only for a profile that has this plugin on.
        return {**work_place.survey(place), "gated": "novogent" in (_get_enabled_plugins() or ())}


def _survey(profiles: list[str]) -> dict:
    from tools.user_device.machines import list_agent_machines

    bots = {}
    for profile in profiles:
        try:
            bots[profile] = _of(profile)
        except Exception:
            bots[profile] = {"place": None, "commands": None, "browser": None, "gated": None}
    return {
        "bots": bots,
        "machines": [machine["label"] for machine in list_agent_machines()],
        "proxy": any(os.environ.get(name) or os.environ.get(name.lower()) for name in PROXIES),
    }


@router.post("/work-place/survey")
async def survey(asked: Survey) -> dict:
    return await asyncio.to_thread(_survey, asked.profiles)
