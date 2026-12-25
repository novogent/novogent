"""What Hermes keeps of the helpers a Bot sent off and serves on no route of its own.

The message that brings helpers back names the batch and each one's place in it, not the helper's id,
which is what Hermes's gateway reads a finished helper's steps by. `reported` answers that id. It opens
nothing: the gateway proves that the helper belongs to the chat it is then asked about.
"""

import asyncio

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()


class Reported(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    batch: str = Field(min_length=1, max_length=200)
    index: int = Field(ge=0, le=10_000)


def _reported(asked: Reported) -> str | None:
    from hermes_cli.web_server_sessions import _open_session_db_for_profile

    store = _open_session_db_for_profile(asked.profile, read_only=True)
    try:
        route = store.coordination.get_delegation_route(delegation_id=asked.batch)
    finally:
        store.close()
    result = route.result if route and isinstance(route.result, dict) else {}
    results = result.get("results")
    if not isinstance(results, list):
        results = [{**result, "task_index": 0}]
    for each in results:
        if isinstance(each, dict) and each.get("task_index", 0) == asked.index:
            helper = each.get("subagent_id")
            return helper if isinstance(helper, str) and helper else None
    return None


@router.post("/helpers/reported")
async def reported(asked: Reported) -> dict:
    return {"helper": await asyncio.to_thread(_reported, asked)}
