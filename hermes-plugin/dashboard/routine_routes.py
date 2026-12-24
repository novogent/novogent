"""Names the routine whose result started a turn in its Bot's own chat.

Hermes admits a routine's result into the Bot Chat under a delivery id made from the routine and its
run (`cron/scheduler_delivery.py`), and no route of its own reads one back. The Novogent server asks
here, so that the turn acts for the person the routine runs for.
"""

import asyncio
import hashlib
import json

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

# The ledger's newest runs of the profile; a result starts its turn right after its run.
RUNS = 200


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
