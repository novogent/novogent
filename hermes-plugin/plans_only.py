"""Only services that a plan covers: a request that would be billed on its own never leaves.

While the operating policy says so, the Novogent server keeps `novogent/plans-only.json` in the
Hermes root with every name of the services a plan covers. This `llm_request` middleware sees each
request of a turn just before it is sent, whatever chose its service: the Bot's own model, a chat's,
a routine's, a helper's or a backup's. The routes that ask a model outside a turn check it too.
"""

import ipaddress
import json
from pathlib import Path
from urllib.parse import urlsplit

PLANS_FILE = "plans-only.json"

REFUSAL = (
    "This workspace only uses services that a plan covers, and {service} is billed for each call, so "
    "nothing was sent. Choose a model a plan covers for this Bot, or let an owner turn that off in "
    "Novogent's operating policy."
)


def _plans() -> dict | None:
    """What a plan covers, or None while every service may be used."""
    from hermes_constants import get_default_hermes_root

    try:
        path = Path(get_default_hermes_root()) / "novogent" / PLANS_FILE
        stored = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return stored if isinstance(stored, dict) else None


def _own_machine(base_url: str) -> bool:
    host = urlsplit(base_url).hostname or ""
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def refused(provider: str, base_url: str = "") -> bool:
    """Whether a request to `provider` at `base_url` would be billed on its own."""
    plans = _plans()
    if plans is None or not provider:
        return False
    if provider in (plans.get("services") or []):
        return False
    address = (base_url or "").rstrip("/")
    known = [str(each).rstrip("/") for each in plans.get("addresses") or []]
    # Only a server somebody named has an address of its own; a known service keeps its name.
    named = provider == "custom" or provider.startswith("custom:")
    return not (named and address and (address in known or _own_machine(address)))


def gate(provider="", base_url="", **_kwargs):
    if not refused(str(provider or ""), str(base_url or "")):
        return None
    from hermes_cli.middleware import RequestBlocked

    # Any other exception would only skip this check; this one ends the turn with the words.
    raise RequestBlocked(REFUSAL.format(service=provider))
