"""A call's words are taken only after its people were told, and the Bot leaves when they cannot be."""

import json
import re
import tempfile
import types
import unittest
from pathlib import Path

from registrations import module, registrations

meetings = module("meetings")
NOTICE = "Notes are being taken in this call."


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


class Element:
    """A visible part of the page that does `pressed` when it is clicked."""

    def __init__(self, pressed=lambda: None):
        self.pressed = pressed
        self.value = ""

    def click(self, timeout=0):
        self.pressed()

    def fill(self, text, timeout=0):
        self.value = text

    def input_value(self):
        return self.value

    def press(self, _key, timeout=0):
        self.pressed()


class Page:
    """A call's page: its chat opens by the button and shows what was sent, unless `mutes`."""

    def __init__(self, mutes=False, lets_in=True):
        self.open = False
        self.messages: list[str] = []
        self.composer = Element(self.send)
        self.mutes, self.lets_in = mutes, lets_in
        self.mouse = types.SimpleNamespace(move=lambda *_: None)

    def send(self):
        if not self.mutes:
            self.messages.append(self.composer.value)
            self.composer.value = ""

    def toggle(self):
        self.open = not self.open

    def is_closed(self):
        return False

    def locator(self, selector):
        return self.composer if self.open and selector == meetings.COMPOSER else None

    def get_by_role(self, _role, name=None, exact=False):
        if name is meetings.CHAT:
            return Element(self.toggle)
        return Element(self.send) if name is meetings.SEND and self.open else None

    def get_by_text(self, text, exact=False):
        if isinstance(text, re.Pattern):
            return None
        return Element() if any(text in message for message in self.messages) else None


def plugin_bot(captions):
    """A stand-in with the parts of the plugin's bot, whose loop hands on `captions`."""
    bot = types.ModuleType("meet_bot")
    code = '''
class _BotState:
    def __init__(self):
        self.lobby_waiting = True
        self.leave_reason = None
    def set(self, **facts):
        self.__dict__.update(facts)
    def record_caption(self, speaker, text):
        raise AssertionError("the plugin's own transcript was written")

observed = []

def _install_caption_observer(page, state):
    observed.append(len(page.messages))

def _drain_loop(page, cfg, state, rt, stop_flag):
    for speaker, text in captions:
        state.record_caption(speaker=speaker, text=text)
    state.set(leave_reason="call_ended")

def run_bot():
    state = _BotState()
    _install_caption_observer(page, state)
    state.record_caption("Eve", "Said before anybody was told")
    _drain_loop(page, None, state, {}, {"stop": False})
    return state

def _in_lobby(page):
    return not page.lets_in
def _probe(page, js):
    return js == "admission"
def _visible(found):
    return found
def _quiet(call):
    return call()
_ADMISSION_PROBE_JS, _DENIED_PROBE_JS = "admission", "denied"
'''
    exec(code, bot.__dict__)
    bot.captions = captions
    return bot


class HoldTest(unittest.TestCase):
    def setUp(self):
        place = tempfile.TemporaryDirectory()
        self.addCleanup(place.cleanup)
        self.folder = Path(place.name)
        self.clock = Clock()

    def run_call(self, page, captions=()):
        bot = plugin_bot(captions)
        self.assertIsNone(meetings.unfit(bot))
        meetings.hold(bot, self.folder, NOTICE, self.clock, self.clock.sleep)
        bot.page = page
        return bot, bot.run_bot()

    def test_the_notice_stands_in_the_chat_before_any_word_is_kept(self):
        page = Page()
        bot, state = self.run_call(page, [
            ("Ada", "I will send"), ("Ada", "I will send the offer"), ("Bora", "Good."),
            ("Ada", "I will send the offer tomorrow."), ("Bora", "Good."),
        ])
        self.assertEqual((page.messages, bot.observed, page.open), ([NOTICE], [1], False))
        self.assertEqual(state.leave_reason, "call_ended")
        said = [(line["who"], line["said"]) for line in meetings.words_of(self.folder)]
        self.assertEqual(said, [("Ada", "I will send the offer tomorrow."), ("Bora", "Good.")])
        self.assertTrue(meetings.read_json(self.folder / meetings.NOTICE)["at"])

    def test_without_the_notice_it_leaves_and_keeps_nothing(self):
        bot, state = self.run_call(Page(mutes=True), [("Ada", "Secret")])
        self.assertEqual((state.leave_reason, bot.observed), ("no_notice", []))
        self.assertEqual(meetings.words_of(self.folder), [])
        self.assertFalse((self.folder / meetings.NOTICE).exists())

    def test_it_leaves_when_nobody_lets_it_in_for_ten_minutes(self):
        page = Page(lets_in=False)
        _, state = self.run_call(page, [("Ada", "Secret")])
        self.assertEqual((state.leave_reason, page.messages), ("lobby_timeout", []))
        self.assertAlmostEqual(self.clock.now - 1000, meetings.LOBBY_S, delta=5)

    def test_a_plugin_that_works_another_way_is_not_used(self):
        bot = plugin_bot(())
        exec("def run_bot():\n    return listen_at_once()", bot.__dict__)
        self.assertEqual(meetings.unfit(bot), "_drain_loop")


class WordsTest(unittest.TestCase):
    def test_a_line_meet_rewrites_stays_one_line(self):
        self.assertEqual(meetings.merged("we could meat on monday", "we could meet on Monday morning"),
                         "we could meet on Monday morning")
        self.assertEqual(meetings.merged("so we meet on Monday at the", "so we meet on Monday at three."),
                         "so we meet on Monday at three.")
        # Meet dropped the start of a long line.
        self.assertEqual(meetings.merged("one two three four five", "three four five six"),
                         "one two three four five six")
        self.assertIsNone(meetings.merged("Yes, on Monday.", "No, on Tuesday."))

    def test_a_record_cut_off_in_the_middle_is_left_out(self):
        with tempfile.TemporaryDirectory() as place:
            line = json.dumps({"n": 0, "who": "Ada", "said": "Hello", "at": 1})
            (Path(place) / meetings.WORDS).write_text(f'{line}\n{{"n": 1, "who"', encoding="utf-8")
            self.assertEqual([each["said"] for each in meetings.words_of(Path(place))], ["Hello"])


class BeginTest(unittest.TestCase):
    def test_a_call_left_before_its_process_came_is_not_begun_by_it(self):
        with tempfile.TemporaryDirectory() as place:
            folder = Path(place) / "meetings" / "meeting-0001"
            self.assertTrue(meetings.begin(folder, {"reason": "left"}))
            self.assertFalse(meetings.begin(folder, {"pid": 1}))
            self.assertEqual(meetings.read_json(folder / meetings.RUN), {"reason": "left"})
            self.assertEqual([each.name for each in folder.iterdir()], [meetings.RUN])


class GateTest(unittest.TestCase):
    def test_a_bot_joins_no_call_by_itself(self):
        self.assertIn(meetings.gate, registrations().hooks["pre_tool_call"])
        for name, args in (("meet_join", {"url": "https://meet.google.com/abc-defg-hij"}),
                           ("terminal", {"command": "hermes -p ada meet join https://meet.google.com/abc-defg-hij"}),
                           ("terminal", {"command": "hermes 'meet' \\\n join https://meet.google.com/abc-defg-hij"}),
                           ("execute_code", {"code": 'run(["hermes", "-p", "ada", "meet", "join", link])'})):
            self.assertEqual(meetings.gate(tool_name=name, args=args)["action"], "block")
        self.assertIsNone(meetings.gate(tool_name="terminal", args={"command": "ls meet"}))


if __name__ == "__main__":
    unittest.main()
