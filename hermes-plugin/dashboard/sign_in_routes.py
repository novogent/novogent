"""The websites a Bot's browser is signed in to, for its page: the list, one more, and one less.

The answers come from the module the Bot's own calls use (sign_ins.py), which keeps the list.
"""

import asyncio
import importlib.util
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

_spec = importlib.util.spec_from_file_location(
    "novogent_plugin_sign_ins", Path(__file__).resolve().parent.parent / "sign_ins.py"
)
sign_ins = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(sign_ins)


class Bot(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)


class Site(Bot):
    site: str = Field(min_length=1, max_length=253)


async def _in_home(profile: str, work) -> dict:
    def run() -> dict:
        from hermes_cli.web_routers._common import _config_profile_scope
        from hermes_constants import get_hermes_home

        with _config_profile_scope(profile, named=True):
            return work(get_hermes_home())

    # The browser answers over a socket, which must not hold the host's loop.
    return await asyncio.to_thread(run)


@router.post("/sign-ins/list")
async def listed(bot: Bot) -> dict:
    return await _in_home(bot.profile, sign_ins.overview)


@router.post("/sign-ins/add")
async def added(asked: Site) -> dict:
    return await _in_home(asked.profile, lambda home: {"kept": sign_ins.note_from_person(home, asked.site)})


@router.post("/sign-ins/end")
async def ended(asked: Site) -> dict:
    return await _in_home(asked.profile, lambda home: sign_ins.sign_out(home, asked.site))
