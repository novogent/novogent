"""The command patterns a person's `always` approval made Hermes keep, sent to the Novogent server.

Hermes keeps such an answer as patterns in the profile's `command_allowlist`, and the
`post_approval_response` hook is the one place that names them; the server attaches them to the
answer it recorded, so the person can take the approval back. The hook runs on the Bot's turn, so
it hands the send to a short-lived thread and returns.
"""

import threading

from .channel import call_server

ROUTE = "approvals"
NAME = "record"
SEND_TIMEOUT_S = 5
PATTERNS_MAX = 20
PATTERN_MAX = 500
_pending = threading.local()


def patterns_of(pattern_key=None, pattern_keys=None) -> list:
    """The patterns an answer kept, as Hermes named them: its list, else its single key."""
    raw = pattern_keys if isinstance(pattern_keys, (list, tuple)) else [pattern_key]
    kept = [str(each)[:PATTERN_MAX] for each in raw if isinstance(each, str) and each]
    return list(dict.fromkeys(kept))[:PATTERNS_MAX]


def _requests(session_key):
    from approval.gate import list_gateway_approvals

    return list_gateway_approvals(session_key)


def remember(session_key=None, request_id=None, command="", description="", pattern_key=None,
             pattern_keys=None, coalesced=False, **_kwargs):
    """The gateway puts the ID in its queue before this hook, but omits it from the response hook."""
    _pending.answer = None
    if coalesced:
        return
    patterns = patterns_of(pattern_key, pattern_keys)
    if not patterns:
        return
    if not request_id and session_key:
        matches = [
            row.get("request_id") for row in _requests(session_key)
            if row.get("command", "") == command and row.get("description", "") == description
            and patterns_of(row.get("pattern_key"), row.get("pattern_keys")) == patterns
        ]
        if len(matches) == 1:
            request_id = matches[0]
    if isinstance(request_id, str) and request_id:
        _pending.answer = (session_key, request_id, patterns)


def _send(root, profile: str, request: str, patterns: list) -> None:
    try:
        call_server(root, NAME, profile, {"request": request, "patterns": patterns},
                    route=ROUTE, timeout=SEND_TIMEOUT_S)
    except Exception:
        pass


def record(choice=None, session_key=None, request_id=None, pattern_key=None, pattern_keys=None,
           coalesced=False, **_kwargs):
    """Both hooks run on the waiting thread. Consume its request before starting the sender."""
    pending = getattr(_pending, "answer", None)
    _pending.answer = None
    if choice != "always" or coalesced or not pending:
        return
    session, request, patterns = pending
    if session != session_key or (request_id and request_id != request):
        return
    if patterns != patterns_of(pattern_key, pattern_keys):
        return
    from .company import _profile, _root

    threading.Thread(
        target=_send, args=(_root(), _profile(), request, patterns),
        name="novogent-approvals", daemon=True,
    ).start()
