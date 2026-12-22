"""The loopback channel to the Novogent server, used by the company tools and the memory provider.

The server writes `server.json` to `novogent/` in the Hermes root that every profile shares: its
loopback address and token. This module has no package-relative imports, because the memory
provider loads it by file path from the synthetic namespace Hermes loads providers under.
"""

import hashlib
import http.client
import json
import re
import sys
import time
import types
import urllib.error
import urllib.request
from contextvars import ContextVar
from pathlib import Path
from uuid import UUID, uuid4

import psutil

CHANNEL_FILE = "server.json"
TIMEOUT_S = 15
_DECISIONS = frozenset({"record_decision", "escalate", "ask_review"})
_decision = ContextVar("novogent_decision", default=None)
# The session, turn and routine or card of the tool call that runs (turns.py sets it). The memory
# provider has its own copy of this module, so the variable lives where every copy finds the same one.
_shared = sys.modules.setdefault("novogent_shared", types.ModuleType("novogent_shared"))
CALL = vars(_shared).setdefault("CALL", ContextVar("novogent_call", default=(None, None, None)))

UNREACHABLE = (
    "Novogent's server cannot be reached right now, so nothing was recorded. Carry on with the "
    "rest of your work and say in your reply that the record is missing."
)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Only the origin in this root's server.json may receive its grant."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(req.full_url, code, msg, headers, fp)


def _answers(pid, port: int, caller: tuple[str, int], timeout: float) -> bool:
    """Whether process `pid`, one of this user's, holds the other end of the connection `caller` made.

    A server that was killed leaves its file, and any user of this machine could then listen on its
    port. The system says who took the connection, so nothing is sent to anybody else.
    """
    if type(pid) is not int:
        return False
    deadline = time.monotonic() + timeout
    try:
        server = psutil.Process(pid)
        if server.username() != psutil.Process().username():
            return False
        while True:
            held = [each for each in server.net_connections("tcp") if each.laddr and each.laddr.port == port]
            # A server that listens on IPv6 as well sees the caller as `::ffff:127.0.0.1`.
            if any(each.raddr and (each.raddr.ip.rpartition(":")[2], each.raddr.port) == caller for each in held):
                return True
            listens = any(each.status == psutil.CONN_LISTEN for each in held)
            if not listens or time.monotonic() > deadline:
                return False
            # It listens and has not taken the connection yet.
            time.sleep(0.005)
    except (psutil.Error, OSError, ValueError, OverflowError):
        return False


class _ServerConnection(http.client.HTTPConnection):
    """A connection that carries nothing until the server's own process has taken it."""

    def __init__(self, *args, pid, **kwargs):
        super().__init__(*args, **kwargs)
        self._pid = pid

    def connect(self):
        super().connect()
        if not _answers(self._pid, self.port, self.sock.getsockname()[:2], self.timeout):
            self.close()
            raise ConnectionRefusedError("Another process listens on the server's port")


class _ToServer(urllib.request.HTTPHandler):
    def http_open(self, req):
        return self.do_open(_ServerConnection, req, pid=req.server_pid)


_direct = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect(), _ToServer())


def decision_call(tool_name, args, next_call, session_id="", turn_id="", tool_call_id="", **_kwargs):
    """Hermes supplies the call ID to execution middleware only. Bind it for this dispatch."""
    if tool_name not in _DECISIONS:
        return next_call(args)
    token = _decision.set((tool_name, session_id or None, turn_id, tool_call_id))
    try:
        return next_call(args)
    finally:
        _decision.reset(token)


def _event_id(profile: str, name: str, session: str | None) -> str:
    call = _decision.get()
    if not call or call[:2] != (name, session or None) or not call[3]:
        return str(uuid4())
    identity = json.dumps([profile, *call], separators=(",", ":")).encode("utf-8")
    return str(UUID(bytes=hashlib.sha256(identity).digest()[:16], version=4))


def current_sender() -> dict | None:
    """Who wrote the message that started this turn, to the Bot alone on a messaging app: the platform,
    its own id of them, and the id an owner names them by. None for every other turn, and whenever
    Hermes does not show that this one person's message is all the turn answers.

    The adapter takes the id from the platform, and Hermes binds it to the turn's context, which no
    model and no tool writes. What a person types into that conversation from another app (a new
    message or one added to the running turn), a wake, a loop and a helper all carry the same chat, so
    each is told apart here."""
    try:
        from agent.delegation_context import is_delegated_child_context
        from agent.turn_facade import detached_fork_origin
        from gateway import session_context as turn

        event = turn._SESSION_TURN_EVENT.get()
        source = getattr(event, "source", None)
        if source is None or is_delegated_child_context() or detached_fork_origin():
            return None
        if event._restored_native_input is not True or event.internal or not event.message_id:
            return None
        if event.turn_origin() or event.turn_client():
            return None
        if source.is_bot or source.shared_session or source.delivered_via_upstream_relay or source.detached_route:
            return None
        # The owner of a linked WhatsApp writing to a contact comes under the contact's address.
        if (event.metadata or {}).get("whatsapp_from_owner"):
            return None
        platform, user = source.platform.value, turn.bound_session_env("HERMES_SESSION_ACTOR_ID")
        if not user or user != source.user_id or source.chat_type != "dm":
            return None
        if turn.bound_session_env("HERMES_SESSION_PLATFORM") != platform:
            return None
        if platform != "whatsapp":
            return {"platform": platform, "user": user, "account": user}
        from gateway.whatsapp_identity import whatsapp_principals

        # WhatsApp may give an address without the number; only its own mapping names the number.
        numbers = [each for kind, each in whatsapp_principals(user) if kind == "pn"]
        return {"platform": platform, "user": user, "account": numbers[0]} if len(numbers) == 1 else None
    except Exception:
        # A Hermes that says this another way proves nobody.
        return None


def is_open(root: Path) -> bool:
    """Whether a Novogent server runs beside this Hermes; it takes its address away as it stops.
    One that was killed leaves it, and its Bots' work stays guarded until a server runs again."""
    return (root / "novogent" / CHANNEL_FILE).exists()


def call_server(
    root: Path,
    name: str,
    profile: str,
    args: dict,
    opener=_direct.open,
    *,
    route: str = "tools",
    session: str | None = None,
    session_title: str | None = None,
    turn: str | None = None,
    run: dict | None = None,
    timeout: float = TIMEOUT_S,
) -> dict:
    """POSTs to the server's `/plugin/<route>/<name>`; a server that is not running is a refusal the
    Bot can carry on from. ``session`` and ``session_title`` name the calling turn's session, for a
    call that answers differently by session (a group session is titled `Group: <room id>`).
    ``turn`` and ``run`` are Hermes's ID of the turn and the routine or card it was started for. A
    tool's own call has all three from the middleware."""
    try:
        channel = json.loads((root / "novogent" / CHANNEL_FILE).read_text(encoding="utf-8"))
        url, token, pid = channel["url"], channel["token"], channel["pid"]
    except (OSError, ValueError, KeyError, TypeError):
        return {"ok": False, "error": UNREACHABLE}
    origin = re.fullmatch(r"http://127\.0\.0\.1:([1-9][0-9]{0,4})", url) if isinstance(url, str) else None
    if not origin or int(origin[1]) > 65535:
        return {"ok": False, "error": UNREACHABLE}
    # openToolChannel writes 32 random bytes as unpadded base64url.
    if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        return {"ok": False, "error": UNREACHABLE}
    body = {"profile": profile, "args": args}
    calling_session, calling_turn, calling_run = CALL.get()
    session, turn, run = session or calling_session, turn or calling_turn, run or calling_run
    if turn:
        body["turn"] = turn
    if run:
        body["run"] = run
    elif session and (sender := current_sender()):
        body["sender"] = sender
    if session:
        body["session"] = session
    if route == "tools" and name in _DECISIONS:
        body["event_id"] = _event_id(profile, name, session)
    if session_title:
        body["session_title"] = session_title
    request = urllib.request.Request(
        f"{url}/plugin/{route}/{name}",
        data=json.dumps(body).encode("utf-8"),
        headers={"content-type": "application/json", "authorization": f"Bearer {token}"},
        method="POST",
    )
    request.server_pid = pid
    try:
        with opener(request, timeout=timeout) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as error:
        with error:
            if 300 <= error.code < 400:
                return {"ok": False, "error": UNREACHABLE}
            try:
                answer = json.loads(error.read())
                if isinstance(answer, dict) and isinstance(answer.get("error"), str):
                    return {"ok": False, "error": answer["error"]}
            except ValueError:
                pass
            return {"ok": False, "error": f"Novogent refused the call ({error.code})."}
    except (urllib.error.URLError, OSError, ValueError):
        return {"ok": False, "error": UNREACHABLE}
