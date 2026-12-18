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


def patterns_of(pattern_key=None, pattern_keys=None) -> list:
    """The patterns an answer kept, as Hermes named them: its list, else its single key."""
    raw = pattern_keys if isinstance(pattern_keys, (list, tuple)) else [pattern_key]
    kept = [str(each)[:PATTERN_MAX] for each in raw if isinstance(each, str) and each]
    return list(dict.fromkeys(kept))[:PATTERNS_MAX]


def _send(profile: str, patterns: list) -> None:
    from .company import _root

    try:
        call_server(_root(), NAME, profile, {"patterns": patterns}, route=ROUTE, timeout=SEND_TIMEOUT_S)
    except Exception:
        pass


def record(choice=None, pattern_key=None, pattern_keys=None, **_kwargs):
    """Hermes calls this after a person answers an approval; only `always` keeps anything."""
    if choice != "always":
        return
    patterns = patterns_of(pattern_key, pattern_keys)
    if not patterns:
        return
    from .company import _profile

    threading.Thread(
        target=_send, args=(_profile(), patterns), name="novogent-approvals", daemon=True
    ).start()
