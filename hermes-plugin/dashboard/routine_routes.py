"""What Hermes's run ledger knows of a Bot's routines and no route of Hermes reads out.

`result-of` names the routine whose result started a turn in its Bot's own chat. Hermes admits a
result into the Bot Chat under a delivery id made from the routine and its run
(`cron/scheduler_delivery.py`). The Novogent server asks here, so that the turn acts for the person
the routine runs for. `due` says when each run was due, so that a late one and a missed one can say so.
`events/preview` reads an app as a routine that starts by itself would, and keeps nothing of it.
"""

import asyncio
import hashlib
import importlib.util
import json
import time
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

# The ledger's newest runs of the profile; a result starts its turn right after its run.
RUNS = 200
# As many of one routine's runs as Hermes's own history looks through.
RUNS_OF_ONE = 100


class Result(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    key: str = Field(pattern=r"^[0-9a-f]{64}$")


def delivery_id(home: str, job_id: str, run_id: str) -> str:
    """The id Hermes gives the delivery of a run's result into the same profile's Bot Chat."""
    named = json.dumps([home, job_id, run_id, home], ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(named.encode("utf-8")).hexdigest()


def _routine(asked: Result) -> str | None:
    from cron.executions import list_executions
    from hermes_cli.web_routers._common import _config_profile_scope
    from hermes_constants import get_hermes_home

    with _config_profile_scope(asked.profile, named=True):
        home = str(get_hermes_home().resolve())
        for run in list_executions(limit=RUNS):
            if delivery_id(home, run["job_id"], run["id"]) == asked.key:
                return run["job_id"]
    return None


@router.post("/routines/result-of")
async def result_of(asked: Result) -> dict:
    return {"routine": await asyncio.to_thread(_routine, asked)}


class Routine(BaseModel):
    profile: str = Field(max_length=200)
    routine: str = Field(max_length=200)


def _due(asked: Routine) -> list[dict]:
    from cron.executions import list_executions
    from hermes_cli.web_routers._common import _config_profile_scope

    with _config_profile_scope(asked.profile, named=True):
        return [
            {"id": run["id"], "status": run["status"], "due": run["scheduled_instant"],
             "finished": run["finished_at"]}
            for run in list_executions(job_id=asked.routine, limit=RUNS_OF_ONE)
            if run["scheduled_instant"]
        ]


@router.post("/routines/due")
async def due(asked: Routine) -> dict:
    """The runs that had a time, newest first; one started by hand or by a webhook has none."""
    return {"runs": await asyncio.to_thread(_due, asked)}


class Preview(BaseModel):
    profile: str = Field(max_length=200)
    # The server checked it against its own schema.
    spec: dict


def _events():
    place = Path(__file__).resolve().parent.parent / "events.py"
    spec = importlib.util.spec_from_file_location("novogent_plugin_events", place)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _preview(asked: Preview) -> dict:
    from hermes_cli.web_routers._common import _config_profile_scope

    with _config_profile_scope(asked.profile, named=True):
        try:
            return _events().preview(asked.spec, time.time())
        except Exception as error:
            return {"trouble": "signIn" if getattr(error, "sign_in", False) else "unreadable"}


@router.post("/routines/events/preview")
async def preview_events(asked: Preview) -> dict:
    """What the last seven days would have started, or why the app could not be read."""
    return await asyncio.to_thread(_preview, asked)
