"""The loopback channel to the Novogent server, used by the company tools and the memory provider.

The server writes `server.json` to `novogent/` in the Hermes root that every profile shares: its
loopback address and token. This module has no package-relative imports, because the memory
provider loads it by file path from the synthetic namespace Hermes loads providers under.
"""

import json
import re
import urllib.error
import urllib.request
from pathlib import Path

CHANNEL_FILE = "server.json"
TIMEOUT_S = 15

UNREACHABLE = (
    "Novogent's server cannot be reached right now, so nothing was recorded. Carry on with the "
    "rest of your work and say in your reply that the record is missing."
)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Only the origin in this root's server.json may receive its grant."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(req.full_url, code, msg, headers, fp)


_direct = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())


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
    timeout: float = TIMEOUT_S,
) -> dict:
    """POSTs to the server's `/plugin/<route>/<name>`; a server that is not running is a refusal the
    Bot can carry on from. ``session`` and ``session_title`` name the calling turn's session, for a
    call that answers differently by session (a group session is titled `Group: <room id>`)."""
    try:
        channel = json.loads((root / "novogent" / CHANNEL_FILE).read_text(encoding="utf-8"))
        url, token = channel["url"], channel["token"]
    except (OSError, ValueError, KeyError, TypeError):
        return {"ok": False, "error": UNREACHABLE}
    origin = re.fullmatch(r"http://127\.0\.0\.1:([1-9][0-9]{0,4})", url) if isinstance(url, str) else None
    if not origin or int(origin[1]) > 65535:
        return {"ok": False, "error": UNREACHABLE}
    # openToolChannel writes 32 random bytes as unpadded base64url.
    if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        return {"ok": False, "error": UNREACHABLE}
    body = {"profile": profile, "args": args}
    if session:
        body["session"] = session
    if session_title:
        body["session_title"] = session_title
    request = urllib.request.Request(
        f"{url}/plugin/{route}/{name}",
        data=json.dumps(body).encode("utf-8"),
        headers={"content-type": "application/json", "authorization": f"Bearer {token}"},
        method="POST",
    )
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
