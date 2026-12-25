"""When the sign-in to a model account ends, for the warning before it does: dates only, never a token.

Hermes keeps such a date for the Nous Portal, and Claude Code for a Claude plan. The end of an access
token says nothing, since Hermes renews it by itself. A service without a date is left out.
"""

import asyncio

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

NOUS = "nous"
CLAUDE_PLAN = "claude-subscription-directsdk-experimental"


class Services(BaseModel):
    services: list[str] = Field(max_length=100)


def _nous() -> int | None:
    from hermes_cli.auth import _parse_iso_timestamp, get_provider_auth_state
    from hermes_cli.auth_nous import nous_grant_expires_at

    ends = nous_grant_expires_at(get_provider_auth_state(NOUS))
    seconds = _parse_iso_timestamp(ends) if ends else None
    return None if seconds is None else int(seconds * 1000)


def _number(value) -> int:
    return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


def _claude_plan() -> int | None:
    from agent import anthropic_credentials as claude

    logins = []
    for read in (
        lambda: claude._load_json_if_exists(claude.claude_code_credentials_path(), "Claude Code credentials"),
        claude._read_claude_code_keychain_payload,
    ):
        try:
            payload = read()
        except Exception:
            # Of two places one may be unreadable, and then nothing says which login is the newer one.
            return None
        login = payload.get("claudeAiOauth") if isinstance(payload, dict) else None
        if isinstance(login, dict):
            logins.append((_number(login.get("expiresAt")), _number(login.get("refreshTokenExpiresAt"))))
    # Claude Code renews one of its two places, so the newer login is the one in use.
    return (max(logins)[1] or None) if logins else None


READERS = {NOUS: _nous, CLAUDE_PLAN: _claude_plan}


def ends_of(services: list[str]) -> dict[str, int]:
    ends = {}
    for service in dict.fromkeys(services):
        if read := READERS.get(service):
            try:
                at = read()
            except Exception:
                # A date that cannot be read is an unknown one, and nobody is warned over it.
                at = None
            if at:
                ends[service] = at
    return ends


@router.post("/sign-in-ends")
async def sign_in_ends(asked: Services) -> dict:
    # Reading the keychain starts a process, which must not hold the host's loop.
    return {"ends": await asyncio.to_thread(ends_of, asked.services)}
