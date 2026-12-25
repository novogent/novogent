"""What Hermes's run ledger knows of a Bot's routines and no route of Hermes reads out.

`result-of` names the routine whose result started a turn in its Bot's own chat. Hermes admits a
result into the Bot Chat under a delivery id made from the routine and its run
(`cron/scheduler_delivery.py`). The Novogent server asks here, so that the turn acts for the person
the routine runs for. `due` says when each run was due, so that a late one and a missed one can say so.
`followed` counts how often routines looked and woke the Bot, and lists the runs that did.
`events/preview` reads an app as a routine that starts by itself would, and keeps nothing of it.
`post` hands a finished run's result to a group. Hermes's own delivery there does not know the people
of a group, so the server checks them before each one and asks for the post here.
"""

import asyncio
import hashlib
import importlib.util
import json
import time
from collections import Counter
from datetime import datetime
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


class Followed(BaseModel):
    profile: str = Field(max_length=200)
    routines: list[str] = Field(max_length=100)
    # Sessions that may be runs of a routine here, such as the ones cards were made in.
    sessions: list[str] = Field(max_length=500)
    since: float = Field(ge=0)
    newest: int = Field(ge=1, le=50)


def _looks(routines: set[str], since: float) -> tuple[Counter, float]:
    """How often each routine started since then, or since the oldest run the ledger still holds."""
    from cron.executions import MAX_TERMINAL_EXECUTIONS, list_executions

    looks: Counter = Counter()
    before, read = None, 0
    while True:
        page = list_executions(limit=500, before_claimed_at=before)
        for run in page:
            if datetime.fromisoformat(run["claimed_at"]).timestamp() < since:
                return looks, since
            if run["status"] != "missed" and run["job_id"] in routines:
                looks[run["job_id"]] += 1
        read += len(page)
        if page:
            before = page[-1]["claimed_at"]
        if len(page) < 500:
            # Hermes drops the oldest runs of the profile above its limit.
            full = read >= MAX_TERMINAL_EXECUTIONS
            return looks, datetime.fromisoformat(before).timestamp() if full else since


def _woken(store, routine: str, since: float) -> int:
    from persistence.conversation.sessions import SessionWindow

    count = 0
    while True:
        page = store.sessions.list_cron_job_runs(routine, SessionWindow(limit=100, offset=count))
        new = sum(run.entry.session.started_at >= since for run in page)
        count += new
        if new < 100:
            return count


def _row(run) -> dict:
    row = run.as_cron_row()
    return {
        **{key: row.get(key) for key in
           ("id", "source", "started_at", "ended_at", "end_reason", "cron_execution_id")},
        "is_active": row.get("ended_at") is None and time.time() - (row.get("last_active") or 0) < 300,
    }


def _followed(asked: Followed) -> dict:
    from hermes_cli.web_routers._common import _config_profile_scope
    from hermes_cli.web_server_sessions import _open_session_db_for_profile
    from persistence.conversation.sessions import SessionWindow

    with _config_profile_scope(asked.profile, named=True):
        looks, since = _looks(set(asked.routines), asked.since)
    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        made = {}
        for session in asked.sessions:
            run = store.sessions.cron_run_identity(session)
            if run:
                made[session] = run.cron_job_id
        routines = []
        for routine in asked.routines:
            newest = store.sessions.list_cron_job_runs(routine, SessionWindow(limit=asked.newest))
            woke = _woken(store, routine, since)
            routines.append({
                "id": routine, "looked": max(looks[routine], woke), "woke": woke,
                "runs": [_row(run) for run in newest],
            })
        return {"since": since, "routines": routines, "made": made}
    finally:
        store.close()


@router.post("/routines/followed")
async def followed(asked: Followed) -> dict:
    """Only a run that woke the Bot has a session, so the rest of the runs only looked."""
    return await asyncio.to_thread(_followed, asked)


class Post(BaseModel):
    room: str = Field(max_length=200)
    routine: str = Field(max_length=200)
    run: str = Field(max_length=300)
    name: str = Field(max_length=400)
    text: str = Field(min_length=1)


def _post(asked: Post) -> str | None:
    from cron.scheduler_delivery_room import deliver_to_room

    job = {"id": asked.routine, "name": asked.name, "execution_id": asked.run}
    return deliver_to_room(job, asked.text, asked.room)


@router.post("/routines/post")
async def post(asked: Post) -> dict:
    """Why the group did not take the result, or no error. A run that was posted is not posted again."""
    return {"error": await asyncio.to_thread(_post, asked)}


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
