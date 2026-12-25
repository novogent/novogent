"""The websites a Bot's browser is signed in to, and signing it out of one.

A cookie does not prove a sign-in, so nothing is guessed from the browser: a site is listed when the
Bot filled in a saved login there, or when a person who took the computer over for a sign-in handed
it back. The list is a file in the Bot's own Hermes home and holds the site and the day, nothing else.

Hermes has no command that signs a browser out of one site, so this speaks the browser's own DevTools
protocol, as Hermes's `browser_preview_signins.py` does. A browser that is off is signed out when it
starts next: `gate` runs before the Bot's first look at a page.
"""

import json
import os
import re
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

FILE = "sign-ins.json"
SITES_MAX = 200
CDP_TIMEOUT = 15
# Everything a site keeps besides cookies, by the browser's own names.
STORAGE = "local_storage,indexeddb,websql,service_workers,cache_storage,file_systems"
BROWSER_TOOLS = frozenset({"browser_exec", "browser_vault"})
# Sees the browser only when it is open already.
SCREEN_TOOL = "computer_use"
ALSO_MAX = 20
HOST = re.compile(r"[a-z0-9_-]+(\.[a-z0-9_-]+)*")

NOT_CLEARED = (
    "A person signed your browser out of {sites}, and that could not be done yet: {why}. Until it is, "
    "your browser stays closed. Go on without it, and tell the person what is left."
)

_lock = threading.Lock()


def site_of(address: str) -> str | None:
    """The host of an address or a bare site name, in small letters; None when it names none."""
    text = str(address or "").strip().lower()
    try:
        host = urlsplit(text if "://" in text else f"https://{text}").hostname or ""
    except ValueError:
        return None
    host = host.rstrip(".")
    return host if len(host) <= 253 and HOST.fullmatch(host) else None


# ── The list ──────────────────────────────────────────────────────────────


def _path(home: Path) -> Path:
    return home / "novogent" / FILE


def read(home: Path) -> list[dict]:
    try:
        kept = json.loads(_path(home).read_text(encoding="utf-8")).get("sites")
    except (OSError, ValueError, AttributeError):
        return []
    return [each for each in kept or [] if isinstance(each, dict) and isinstance(each.get("site"), str)]


def _change(home: Path, change) -> list[dict]:
    """Rewrites the list. The Bot's turn and the API host may both do so at once."""
    path = _path(home)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with _lock, open(path.with_suffix(".lock"), "a", encoding="utf-8") as held:
        try:
            import fcntl

            fcntl.flock(held, fcntl.LOCK_EX)
        except ImportError:  # Windows has no flock; the write below still replaces the file in one step
            pass
        sites = change(read(home))[-SITES_MAX:]
        fresh = path.with_suffix(f".{os.getpid()}.tmp")
        fresh.write_text(json.dumps({"sites": sites}), encoding="utf-8")
        os.chmod(fresh, 0o600)
        os.replace(fresh, path)
        return sites


def add(home: Path, address: str, how: str, now: float | None = None) -> None:
    """Notes a sign-in; a newer one on the same site takes the older one's place."""
    site = site_of(address)
    if site is None:
        return
    entry = {"site": site, "how": how, "at": int(now or time.time()), "waiting": False}
    _change(home, lambda sites: [each for each in sites if each["site"] != site] + [entry])


# ── The browser ───────────────────────────────────────────────────────────


class HermesBrowser:
    """The one browser whose profile this Bot keeps. Hermes offers plugins no API for it, so these are
    its own modules at the installed version; tests/test_sign_ins.py checks that they are still there."""

    def keeps(self) -> bool:
        """Whether sign-ins outlast a session here, in a browser on this machine that is the Bot's own."""
        from bots.desktop import placement, runtime
        from browser import desktop_profile, session_cloud
        from browser.session_cdp import get_cdp_override_raw
        from hermes_cli.config import load_config_readonly

        if placement.resolve().where != placement.GATEWAY:
            return False
        if get_cdp_override_raw() or session_cloud.get_cloud_provider() is not None:
            return False
        if session_cloud.get_browser_engine() == "lightpanda":
            return False
        if (load_config_readonly().get("browser") or {}).get("use_real_profile"):
            return False
        on_screen = bool(runtime.published_env().get("DISPLAY"))
        return bool(session_cloud.user_data_dir()) or on_screen or desktop_profile.profile_dir().is_dir()

    def session_keeps(self, task_id: str | None) -> bool:
        from browser.session import session_for_task

        session = session_for_task(task_id)
        return bool(session.get("shared_profile")) and not (session.get("features") or {}).get("real_profile")

    def running(self) -> str | None:
        """The DevTools address of the browser that runs on the Bot's profile, else None."""
        from browser import desktop_profile, launcher

        found = launcher.running_instance(str(desktop_profile.profile_dir()))
        return f"ws://127.0.0.1:{found[0]}{found[1]}" if found else None

    def start(self) -> str | None:
        """Starts the browser the Bot is about to use; None when its next one keeps no profile, or
        when computer.py refuses the call because it would open on a person's own desktop."""
        from browser import launcher
        from browser.session import _launch_target, ensure_screen_for_headed_chromium

        from . import computer

        if computer.own_screen("browser_exec"):
            return None
        ensure_screen_for_headed_chromium()
        key, launch, shared = _launch_target("novogent-sign-out")
        if not shared:
            return None
        browser, error = launcher.launch_chromium(key, **launch)
        if browser is None:
            raise RuntimeError(error or "the browser did not start")
        return browser.cdp_url


class DevTools:
    """One connection to a browser's DevTools address."""

    def __init__(self, url: str):
        from agent.proxy_bypass import loopback_connect_kwargs
        from websockets.sync.client import connect

        self.socket = connect(
            url, open_timeout=CDP_TIMEOUT, close_timeout=2, max_size=None, **loopback_connect_kwargs(url)
        )
        self.last = 0

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.socket.close()

    def call(self, method: str, params: dict | None = None, session: str | None = None) -> dict:
        self.last += 1
        message = {"id": self.last, "method": method, "params": params or {}}
        self.socket.send(json.dumps({**message, "sessionId": session} if session else message))
        until = time.monotonic() + CDP_TIMEOUT
        while True:
            answer = json.loads(self.socket.recv(timeout=max(0.1, until - time.monotonic())))
            if answer.get("id") != self.last:
                continue
            if "error" in answer:
                raise RuntimeError(f"{method} failed")
            return answer.get("result") or {}


def _under(host: str, base: str) -> bool:
    return host == base or host.endswith(f".{base}")


def _host_of(cookie: dict) -> str:
    return str(cookie.get("domain") or "").lstrip(".")


def base_of(site: str, cookies: list[dict]) -> str:
    """The widest domain that shares sign-ins with the site: the shortest one a cookie sent to it covers.

    Only a domain that starts with a dot reaches other addresses. A browser takes no such cookie for a
    whole public suffix such as `co.uk`, so no list of those is needed.
    """
    shared = {_host_of(each) for each in cookies if str(each.get("domain") or "").startswith(".")}
    return min((each for each in shared if each and _under(site, each)), key=len, default=site)


def reach_of(site: str, cookies: list[dict], listed: list[str]) -> list[str]:
    """Every other address that is signed out with the site, the shared domain first."""
    base = base_of(site, cookies)
    hosts = {base, *(_host_of(each) for each in cookies), *listed}
    return sorted((each for each in hosts if _under(each, base) and each != site), key=lambda each: (each != base, each))


def _key(cookie: dict) -> dict:
    fields = ("name", "domain", "path", "partitionKey")
    return {field: cookie[field] for field in fields if cookie.get(field) is not None}


def clear(devtools, site: str, listed: list[str]) -> list[str]:
    """Removes what the browser keeps for a site and every address that shares its domain, and looks
    again. Returns those addresses. Raises when something of them is still there."""
    cookies = devtools.call("Storage.getCookies").get("cookies") or []
    base = base_of(site, cookies)
    also = reach_of(site, cookies, listed)

    def of_site(cookie: dict) -> bool:
        return _under(_host_of(cookie), base)

    target = devtools.call("Target.createTarget", {"url": "about:blank", "background": True})["targetId"]
    try:
        session = devtools.call("Target.attachToTarget", {"targetId": target, "flatten": True})["sessionId"]
        for cookie in filter(of_site, cookies):
            devtools.call("Network.deleteCookies", _key(cookie), session)
        for host in (site, *also):
            for scheme in ("https", "http"):
                devtools.call(
                    "Storage.clearDataForOrigin", {"origin": f"{scheme}://{host}", "storageTypes": STORAGE}, session
                )
    finally:
        devtools.call("Target.closeTarget", {"targetId": target})
    # An open page of the site may set a fresh cookie at once; only what was there before signs it in.
    held = [{**_key(each), "value": each.get("value")} for each in filter(of_site, cookies)]
    left = devtools.call("Storage.getCookies").get("cookies") or []
    if any({**_key(each), "value": each.get("value")} in held for each in left):
        raise RuntimeError("the browser still keeps cookies of the site")
    return also


def _finish(home: Path, url: str, connect=DevTools) -> dict[str, list[str]]:
    """Signs the running browser out of every site that waits. Answers what went with each."""
    gone: dict[str, list[str]] = {}
    asked = [each["site"] for each in read(home) if each.get("waiting")]
    if not asked:
        return gone
    with connect(url) as devtools:
        for waiting in asked:
            gone[waiting] = clear(devtools, waiting, [each["site"] for each in read(home)])
            also = {waiting, *gone[waiting]}
            _change(home, lambda sites, also=also: [each for each in sites if each["site"] not in also])
    return gone


# ── What the page and the Bot's calls use ─────────────────────────────────


def overview(home: Path, browser=None, connect=DevTools) -> dict:
    """The list as people see it. A sign-out that waited is done here once the browser runs again."""
    browser = browser or HermesBrowser()
    if not browser.keeps():
        return {"kept": False, "sites": []}
    cookies: list[dict] = []
    if read(home) and (url := browser.running()):
        try:
            _finish(home, url, connect)
            with connect(url) as devtools:
                cookies = devtools.call("Storage.getCookies").get("cookies") or []
        except Exception:  # a sign-out goes on waiting, which its row says
            pass
    sites = read(home)
    listed = [each["site"] for each in sites]
    return {
        "kept": True,
        "sites": [
            {
                "site": each["site"],
                "how": "login" if each.get("how") == "login" else "person",
                "at": int(each.get("at") or 0) * 1000,
                "waiting": bool(each.get("waiting")),
                # While the browser is off only the list tells which addresses belong together.
                "also": (reach_of(each["site"], cookies, listed) if cookies else _with(each["site"], listed))[:ALSO_MAX],
            }
            for each in reversed(sites)
        ],
    }


def _with(site: str, listed: list[str]) -> list[str]:
    """Which listed sites certainly go with this one: those one of the two names lies under."""
    own = site.removeprefix("www.")
    return [
        each for each in listed
        if each != site and (_under(each, own) or _under(site, each.removeprefix("www.")))
    ]


def sign_out(home: Path, site: str, browser=None, connect=DevTools) -> dict:
    """Signs the browser out of a listed site, now or, while it is off, when it starts next."""
    browser = browser or HermesBrowser()
    if site not in {each["site"] for each in read(home)}:
        return {"state": "unknown", "also": []}
    _change(home, lambda sites: [{**each, "waiting": each.get("waiting") or each["site"] == site} for each in sites])
    url = browser.running()
    if not url:
        return {"state": "waiting", "also": []}
    try:
        return {"state": "out", "also": _finish(home, url, connect).get(site, [])[:ALSO_MAX]}
    except Exception:
        return {"state": "waiting", "also": []}


def note_from_person(home: Path, site: str, browser=None) -> bool:
    """A person signed in on the Bot's computer and handed it back."""
    if site_of(site) is None or not (browser or HermesBrowser()).keeps():
        return False
    add(home, site, "person")
    return True


def note(tool_name: str = "", args=None, result=None, task_id: str | None = None, **_kwargs) -> None:
    """Hermes's `post_tool_call`: a saved login the Bot filled in is a site it signed in to."""
    if tool_name != "browser_vault" or not isinstance(args, dict) or args.get("target") == "preview":
        return
    try:
        answer = json.loads(result) if isinstance(result, str) else result
        if not isinstance(answer, dict) or not answer.get("origin"):
            return
        filled = answer.get("fill") if "fill" in answer else answer
        if not isinstance(filled, dict) or not filled.get("success"):
            return
        # A card, an address and a one-time code are filled the same way and are no sign-in.
        if "fill" not in answer and answer.get("kind") != "login":
            return
        if HermesBrowser().session_keeps(task_id):
            from hermes_constants import get_hermes_home

            add(get_hermes_home(), str(answer["origin"]), "login")
    except Exception:  # the list may miss a site; the Bot's work never fails for it
        return


def gate(tool_name: str = "", home: Path | None = None, browser=None, connect=DevTools, **_kwargs) -> dict | None:
    """Hermes's `pre_tool_call`: a sign-out that waits is done before the Bot sees a page again."""
    if tool_name not in BROWSER_TOOLS and tool_name != SCREEN_TOOL:
        return None
    if home is None:
        from hermes_constants import get_hermes_home

        home = get_hermes_home()
    waiting = [each["site"] for each in read(home) if each.get("waiting")]
    if not waiting:
        return None
    browser = browser or HermesBrowser()
    try:
        if browser.keeps():
            url = browser.running() or (browser.start() if tool_name in BROWSER_TOOLS else None)
            if url:
                _finish(home, url, connect)
    except Exception as error:
        why = str(error).strip() or "the browser did not answer"
        return {"action": "block", "message": NOT_CLEARED.format(sites=", ".join(waiting), why=why)}
    return None
