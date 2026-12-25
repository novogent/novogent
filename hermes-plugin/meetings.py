"""One Google Meet call a person sent a Bot to: join, say so in the call's chat, then take the words.

Hermes's official `google-meet` plugin joins a call and reads Google's captions. It tells nobody in the
call and has no way to write in the chat, so this module runs that plugin's own bot and holds it at the
door of the call: it reads no caption until the notice is seen in the call's chat, and leaves when the
notice cannot be sent. Where the installed plugin no longer has the parts this needs, no call is joined.

The Novogent server starts `hermes -p <profile> novogent-meeting run <id>` as a process of its own and
reads what it leaves in the call's folder through `dashboard/meeting_routes.py`. For the same reason the
plugin's own tools, which would join without a notice, are refused to Bots.
"""

import json
import os
import platform
import re
import signal
import sys
import time
import types
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Callable, Optional

PLUGIN = "google-meet"
COMMAND = "novogent-meeting"
MEETING_ID = re.compile(r"[A-Za-z0-9_-]{8,64}")
LINK = re.compile(r"https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}")

# Nobody let the Bot in after this long, and it leaves.
LOBBY_S = 10 * 60
# Meet offered neither the call nor a place to wait: it wants an account, or refuses the server.
NO_WAY_IN_S = 60
LONGEST = "4h"
NOTICE_S = 45
SHOWN_S = 12
# A caption on disk is at most this old, so a computer that fails loses no more of the call.
KEPT_EVERY_S = 5.0
# About seven hours of speech, and little enough for one message between two computers.
WORDS_CHARS = 400_000

# What of the plugin's bot the hold replaces or asks; without one of them it cannot be held.
PARTS = ("run_bot", "_BotState", "_drain_loop", "_install_caption_observer", "_in_lobby", "_probe",
         "_visible", "_quiet", "_ADMISSION_PROBE_JS", "_DENIED_PROBE_JS")

RUN, NOTICE, WORDS = "run.json", "notice.json", "words.jsonl"


def root() -> Path:
    from hermes_constants import get_hermes_home

    return Path(get_hermes_home()) / "novogent" / "meetings"


def folder_of(meeting: str) -> Path:
    if not MEETING_ID.fullmatch(meeting):
        raise ValueError("Not a meeting's id.")
    return root() / meeting


def write_json(path: Path, value: dict) -> None:
    """Whole or not at all, because the server reads it while the call runs."""
    fresh = path.with_suffix(".new")
    fresh.write_text(json.dumps(value), encoding="utf-8")
    fresh.replace(path)


def begin(folder: Path, run: dict) -> bool:
    """Writes how a call began, once: of its process and a person who leaves first, the earlier one counts."""
    folder.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    folder.mkdir(mode=0o700, exist_ok=True)
    fresh = folder / f"begin-{os.getpid()}-{time.monotonic_ns()}"
    fresh.write_text(json.dumps(run), encoding="utf-8")
    try:
        os.link(fresh, folder / RUN)
    except FileExistsError:
        return False
    finally:
        fresh.unlink()
    return True


def read_json(path: Path) -> dict:
    try:
        value = json.loads(path.read_text(encoding="utf-8-sig"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


# The words


def _bare(word: str) -> str:
    return re.sub(r"\W+", "", word).casefold()


def merged(held: str, text: str) -> Optional[str]:
    """`held` as Meet writes it now, or null when `text` is something new.

    Meet repeats a line from its start each time a word is added or corrected, and drops the start of a
    long one.
    """
    if held == text:
        return held
    before, after = held.split(), text.split()
    a, b = [_bare(word) for word in before], [_bare(word) for word in after]
    least = min(len(a), len(b))
    if a[:least] == b[:least]:
        return text if len(b) >= len(a) else held
    for size in range(min(least, 60), 2, -1):
        if a[-size:] == b[:size]:
            return " ".join([*before, *after[size:]])
    blocks = SequenceMatcher(None, a[:least + 2], b[:least + 2], autojunk=False).get_matching_blocks()
    if sum(block.size for block in blocks) >= 0.6 * least:
        return text if len(b) >= 0.8 * len(a) else held
    return None


class Words:
    """The captions as one line for each time somebody speaks, written to a file as they grow.

    A later record of the same `n` replaces the earlier one, so the file is only ever added to.
    """

    def __init__(self, path: Path, clock: Callable[[], float] = time.time) -> None:
        self.path, self.clock = path, clock
        self.recent: list[dict] = []
        self.unwritten: dict[int, dict] = {}
        self.count = self.chars = 0
        self.written_at = clock()

    def take(self, who: str, text: str) -> None:
        who, text = " ".join((who or "").split())[:200], " ".join((text or "").split())
        if not text or self.chars >= WORDS_CHARS:
            return
        now = self.clock()
        for line in reversed(self.recent):
            if line["who"] != who:
                continue
            said = merged(line["said"], text)
            if said is None:
                continue
            if said != line["said"]:
                self.chars += len(said) - len(line["said"])
                line["said"] = said
                self.unwritten[line["n"]] = line
            break
        else:
            line = {"n": self.count, "who": who, "said": text, "at": now}
            self.count += 1
            self.chars += len(text)
            # Meet shows the last few lines at once and sends each of them again with every word.
            self.recent = [*self.recent[-11:], line]
            self.unwritten[line["n"]] = line
        if now - self.written_at >= KEPT_EVERY_S:
            self.write()

    def write(self) -> None:
        self.written_at = self.clock()
        if not self.unwritten:
            return
        lines = "".join(json.dumps(line, ensure_ascii=False) + "\n" for line in self.unwritten.values())
        self.unwritten = {}
        with self.path.open("a", encoding="utf-8") as file:
            file.write(lines)


def words_of(folder: Path) -> list[dict]:
    """Every line of the call, in the order they were begun."""
    lines: dict[int, dict] = {}
    try:
        text = (folder / WORDS).read_text(encoding="utf-8")
    except OSError:
        return []
    for row in text.splitlines():
        try:
            line = json.loads(row)
            lines[line["n"]] = {"who": line["who"], "said": line["said"], "at": line["at"]}
        except (ValueError, KeyError, TypeError):
            # The last record of a process that was ended while it wrote.
            continue
    return [lines[n] for n in sorted(lines)]


# The notice


CHAT = re.compile(r"chat with everyone", re.IGNORECASE)
COMPOSER = 'textarea[aria-label*="end a message" i], textarea[placeholder*="end a message" i]'
SEND = re.compile(r"^send( a)? message", re.IGNORECASE)
NOT_SENT = re.compile(
    r"(couldn[’']t|can[’']t|could not|unable to|failed to) (be )?(send|sent|deliver)|message (was )?not sent",
    re.IGNORECASE)
NO_ANSWER = re.compile(r"No one responded to your request to join", re.IGNORECASE)


def _press(bot, target) -> bool:
    return target is not None and bool(bot._quiet(lambda: (target.click(timeout=3_000), True)))


def _chat_button(bot, page):
    return (bot._visible(page.get_by_role("button", name=CHAT))
            or bot._visible(page.locator("button[data-panel-id='2']")))


def _sent(bot, page, composer, notice: str) -> bool:
    """Whether the notice stands among the messages, and no longer in the box it was typed in."""
    typed = bot._quiet(composer.input_value)
    return typed == "" and bot._visible(page.get_by_text(notice[:80], exact=False)) is not None


def tell(bot, page, notice: str, stopping: Callable[[], bool], clock=time.time, sleep=time.sleep) -> bool:
    """Writes the notice in the call's chat once; true only when it is seen there."""
    until = clock() + NOTICE_S
    composer = None
    while composer is None:
        if stopping() or clock() > until:
            return False
        composer = bot._visible(page.locator(COMPOSER))
        if composer is None:
            # Meet hides its bar while the pointer rests, and a first visit has tips to close.
            bot._quiet(lambda: page.mouse.move(640, 700))
            _press(bot, bot._visible(page.get_by_role("button", name="Got it", exact=True)))
            _press(bot, _chat_button(bot, page))
            sleep(1.0)
    if not bot._quiet(lambda: (composer.fill(notice, timeout=3_000), True)):
        return False
    # Sent once: a second try could write it twice, and leaving is always safe.
    if not _press(bot, bot._visible(page.get_by_role("button", name=SEND))):
        if not bot._quiet(lambda: (composer.press("Enter", timeout=3_000), True)):
            return False
    until = clock() + SHOWN_S
    while clock() <= until and not stopping():
        sleep(1.0)
        if _sent(bot, page, composer, notice):
            # Meet shows a message before it is delivered and marks it when it was not.
            sleep(2.0)
            kept = (_sent(bot, page, composer, notice)
                    and bot._visible(page.get_by_text(NOT_SENT)) is None)
            # Closed again: words people write there could read like Meet's own word that the call ended.
            _press(bot, _chat_button(bot, page))
            return kept
    return False


# The hold


def admitted(bot, page, state, stopping: Callable[[], bool], clock=time.time, sleep=time.sleep) -> bool:
    """Waits at the door; false with the reason in the bot's status when it stays closed."""
    begun = clock()
    knocked = False
    while not stopping():
        if page.is_closed():
            state.set(leave_reason="page_closed")
            return False
        lobby = bot._in_lobby(page)
        if not lobby and bot._probe(page, bot._ADMISSION_PROBE_JS):
            state.set(lobby_waiting=False, joined_at=clock())
            return True
        if bot._probe(page, bot._DENIED_PROBE_JS):
            unanswered = bot._visible(page.get_by_text(NO_ANSWER)) is not None
            state.set(leave_reason="lobby_timeout" if unanswered else "denied")
            return False
        knocked = knocked or lobby or bool(state.lobby_waiting)
        waited = clock() - begun
        if waited > LOBBY_S:
            state.set(leave_reason="lobby_timeout")
            return False
        if not knocked and waited > NO_WAY_IN_S:
            state.set(leave_reason="denied")
            return False
        sleep(1.0)
    return False


def unfit(bot) -> Optional[str]:
    """The first part of the plugin's bot that the hold needs and does not find, or null."""
    for name in PARTS:
        if not hasattr(bot, name):
            return name
    if not callable(getattr(bot._BotState, "record_caption", None)):
        return "record_caption"
    # A replaced part holds only where the bot looks it up by its name.
    runs = getattr(getattr(bot.run_bot, "__code__", None), "co_names", ())
    drains = getattr(getattr(bot._drain_loop, "__code__", None), "co_names", ())
    for name, used in (("_drain_loop", runs), ("_install_caption_observer", runs), ("record_caption", drains)):
        if name not in used:
            return name
    return None


def choose_language(page, language: str) -> bool:
    """Picks the language spoken from Meet's caption settings; its names there carry a region at times."""
    named = re.compile(rf"^{re.escape(language)}\b", re.IGNORECASE)
    option = page.get_by_role("option", name=named).first
    if not option.is_visible():
        box = page.get_by_role("combobox", name=re.compile(r"meeting language", re.IGNORECASE)).first
        if not box.is_visible():
            page.get_by_role("button", name=re.compile(r"open caption settings", re.IGNORECASE)).first.click(timeout=2_000)
        box.click(timeout=2_000)
    option.click(timeout=2_000)
    return True


def hold(bot, folder: Path, notice: str, clock=time.time, sleep=time.sleep) -> Words:
    """Replaces the bot's parts, so that nothing of the call is read or kept before the notice."""
    drain, observe = bot._drain_loop, bot._install_caption_observer
    words = Words(folder / WORDS, clock)
    told = {"at": None}

    def install(page, state) -> None:
        if told["at"]:
            observe(page, state)

    def record(state, speaker: str = "", text: str = "") -> None:
        if told["at"]:
            words.take(speaker, text)

    def held(page, cfg, state, rt, stop_flag) -> None:
        def stopping() -> bool:
            return bool(stop_flag["stop"])

        if not admitted(bot, page, state, stopping, clock, sleep):
            return
        if not tell(bot, page, notice, stopping, clock, sleep):
            if not stopping():
                state.set(leave_reason="no_notice")
            return
        told["at"] = clock()
        write_json(folder / NOTICE, {"at": told["at"]})
        # With a language to choose, the bot itself starts to read once it chose it.
        if not getattr(cfg, "caption_language", ""):
            install(page, state)
        try:
            drain(page, cfg, state, rt, stop_flag)
        finally:
            words.write()

    bot._drain_loop, bot._install_caption_observer = held, install
    bot._BotState.record_caption = record
    if hasattr(bot, "_set_caption_language"):
        bot._set_caption_language = choose_language
    return words


# The process


def _mounted():
    """The installed plugin's bot, imported the way the plugin starts it; null when it is not installed."""
    import importlib

    home = root().parent.parent / "plugins" / PLUGIN
    if not (home / "meet_bot.py").is_file():
        return None
    package = types.ModuleType("google_meet_plugin")
    package.__path__ = [str(home)]
    sys.modules["google_meet_plugin"] = package
    return importlib.import_module("google_meet_plugin.meet_bot")


def readiness() -> str:
    """`ready`, `missing` something a set-up brings, or `unfit`: this computer or plugin version cannot."""
    from importlib.util import find_spec

    from hermes_cli.browser_runtime import chromium_executable

    if platform.system() not in {"Linux", "Darwin"}:
        return "unfit"
    try:
        bot = _mounted()
        if bot is None:
            return "missing"
        if unfit(bot):
            return "unfit"
        return "ready" if find_spec("playwright") and chromium_executable() else "missing"
    except Exception:
        # A package the plugin imports is not there yet, and a set-up brings it.
        return "missing"


def _run(meeting: str) -> int:
    from gateway.status import get_process_start_time
    from tools.environments.local import served_profile_child_env

    wish = json.loads(sys.stdin.read())
    link, guest, notice = wish["link"], wish["guest"], wish["notice"]
    if not LINK.fullmatch(link) or not notice.strip():
        return 2
    folder = folder_of(meeting)
    own = {"pid": os.getpid(), "born": get_process_start_time(os.getpid())}
    if not begin(folder, own):
        # The same call asked twice is joined once, and one its person left already is not joined.
        return 0

    def refuse(reason: str) -> int:
        write_json(folder / RUN, {**own, "reason": reason})
        return 1

    # A press on "Leave now" before the bot listens for it itself ends the process where it stands.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(refuse("left")))
    # The browser gets no key of the Bot or the company.
    env = served_profile_child_env()
    if os.environ.get("PYTHONPATH"):
        env["PYTHONPATH"] = os.environ["PYTHONPATH"]
    os.environ.clear()
    os.environ.update(env)
    os.environ.update({
        "HERMES_MEET_URL": link, "HERMES_MEET_OUT_DIR": str(folder), "HERMES_MEET_GUEST_NAME": guest,
        "HERMES_MEET_DURATION": LONGEST, "HERMES_MEET_LOBBY_TIMEOUT": str(LOBBY_S),
        "HERMES_MEET_MODE": "transcribe", "_HERMES_MEET_CAPTION_LANGUAGE": wish.get("language") or "",
    })
    bot = _mounted()
    if bot is None or unfit(bot):
        return refuse("unfit")
    hold(bot, folder, " ".join(notice.split()))
    return bot.run_bot()


def setup(parser) -> None:
    actions = parser.add_subparsers(dest="meeting_action", required=True)
    actions.add_parser("check", help="Print whether this profile can take notes in a call")
    run = actions.add_parser("run", help="Join one call and take its words; the call is read from stdin")
    run.add_argument("meeting")


def command(args) -> int:
    if args.meeting_action == "check":
        print(json.dumps({"ready": readiness()}))
        return 0
    return _run(args.meeting)


# What Bots may not do


OWN_TOOLS = frozenset({"meet_join", "meet_say"})
OWN_COMMANDS = re.compile(rf"\bhermes\b[^\n;|&]*\b(meet\s+(join|say)|{COMMAND}\s+run)\b")
REFUSED = (
    "Nobody was told, so this call was not joined. A person starts the notes of a call themselves on your "
    "page under Meeting notes: you then join, write in the call's chat that notes are taken, and the "
    "notes come to that person. Tell them where it is. Do not join a call another way."
)


def gate(tool_name: str = "", args: Any = None, **_: Any) -> Optional[dict]:
    """Refuses the plugin's own way into a call, which tells nobody in it."""
    asked = args if isinstance(args, dict) else {}
    line = asked.get("command") or asked.get("code") or ""
    # Quotes, a list of arguments and a line carried on hide no command.
    if tool_name in OWN_TOOLS or (
            isinstance(line, str) and OWN_COMMANDS.search(re.sub(r"\\\n|[\\\"',\[\]]", " ", line))):
        return {"action": "block", "message": REFUSED}
    return None
