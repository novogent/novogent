"""Finds the name a Bot's mail server signs its sender checks with.

Hermes believes who wrote a mail only from the `Authentication-Results` header of the server that
received it, and drops every mail until `EMAIL_AUTHSERV_ID` names that server. The Novogent server
asks here for the name after an email account is saved. This route changes nothing in the mailbox.
"""

import email
import re
from collections.abc import Iterable
from email.message import Message
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter()

# Hermes documents this name for Gmail, so its mailbox need not be read.
KNOWN = {"imap.gmail.com": "mx.google.com", "imap.googlemail.com": "mx.google.com"}

NEWEST = 30
ENOUGH_MAILS = 3
ENOUGH_SENDERS = 2
TIMEOUT = 10
HEADERS = "(BODY.PEEK[HEADER.FIELDS (FROM RECEIVED AUTHENTICATION-RESULTS)])"
HOST = re.compile(r"[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+")
RECEIVED_BY = re.compile(r"\bby\s+([a-z0-9.-]+)", re.IGNORECASE)


class Receiver(BaseModel):
    # In the body: a `?profile=` would send the request to that profile's own plugin host.
    profile: str = Field(max_length=200)
    # `none` only says how it stands, `again` looks although a name is saved: the account changed.
    search: Literal["none", "missing", "again"] = "none"


def _organisation(host: str) -> str:
    labels = host.split(".")
    # `example.co.uk` is one organisation, `co.uk` none.
    short = len(labels) > 2 and len(labels[-1]) == 2 and len(labels[-2]) <= 3
    return ".".join(labels[-3 if short else -2 :])


def _received_by(mail: Message) -> str | None:
    """The first server named in full, newest hop first: the receiving side writes on top."""
    for line in mail.get_all("Received") or []:
        named = RECEIVED_BY.search(" ".join(str(line).split()))
        if named and HOST.fullmatch(host := named.group(1).lower()):
            return host
    return None


def receiver_of(mails: Iterable[Message], own_domain: str) -> str | None:
    """The name every mail from outside agrees on; None while they prove none.

    A server that checks no sender leaves the topmost header to whoever wrote the mail. So one mail
    without it, a second name, or a name of another organisation than the receiving server's ends
    the search.
    """
    from plugins.platforms.email.adapter import _ar_clauses, _domain_of, _extract_email_address

    names, senders, count = set(), set(), 0
    for mail in mails:
        host = _received_by(mail)
        sender = _domain_of(_extract_email_address(str(mail.get("From", ""))))
        # Mail inside the domain, or put there by the provider, is often not checked.
        if host is None or not sender or sender == own_domain:
            continue
        results = mail.get_all("Authentication-Results")
        clauses = _ar_clauses(" ".join(str(results[0]).split())) if results else None
        name = clauses[0].strip().lower() if clauses else ""
        if not HOST.fullmatch(name) or _organisation(name) != _organisation(host):
            return None
        names.add(name)
        senders.add(sender)
        count += 1
    if len(names) != 1 or count < ENOUGH_MAILS or len(senders) < ENOUGH_SENDERS:
        return None
    return names.pop()


def _newest(adapter) -> list[Message]:
    from plugins.platforms.email.adapter import _close_imap, _send_imap_id

    imap = adapter._connect_imap()
    try:
        imap.sock.settimeout(TIMEOUT)
        imap.login(adapter._address, adapter._password)
        _send_imap_id(imap)
        status, found = imap.select("INBOX", readonly=True)
        total = int(found[0] or 0) if status == "OK" else 0
        if total == 0:
            return []
        _, rows = imap.fetch(f"{max(1, total - NEWEST + 1)}:{total}", HEADERS)
        return [email.message_from_bytes(row[1]) for row in rows if isinstance(row, tuple)]
    finally:
        _close_imap(imap)


def _look(search: str) -> dict:
    """`off`: Hermes checks no sender here; `set`: a name is saved; `found`, `missing`: the search."""
    from gateway.config import Platform, load_gateway_config
    from plugins.platforms.email.adapter import EmailAdapter, _domain_of

    config = load_gateway_config().platforms.get(Platform.EMAIL)
    if config is None:
        return {"state": "off", "name": None}
    adapter = EmailAdapter(config)
    if not adapter._require_authenticated_sender:
        return {"state": "off", "name": None}
    if adapter._authserv_id and search != "again":
        return {"state": "set", "name": None}
    name = None
    if search != "none":
        name = KNOWN.get(adapter._imap_host.lower())
        if name is None:
            name = receiver_of(_newest(adapter), _domain_of(adapter._address))
    return {"state": "found" if name else "missing", "name": name}


@router.post("/email/receiver")
async def receiver(asked: Receiver) -> dict:
    from hermes_cli.web_routers._common import config_scoped_to_thread

    try:
        return await config_scoped_to_thread(asked.profile, lambda: _look(asked.search))
    except HTTPException:
        raise
    except Exception as error:
        # A mail server's own words can name the account.
        raise HTTPException(502, f"The mailbox could not be read ({type(error).__name__})") from None
