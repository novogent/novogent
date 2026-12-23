"""The setup's next step reaches a conversation once per change, and never a run or a helper."""

import json
import unittest
from pathlib import Path
from unittest import mock

from registrations import module

company = module("company")
onboarding = module("onboarding")
settings_offers = module("settings_offers")
turns = module("turns")


def answer(text):
    return {"ok": True, "result": {"text": text}}


class OnboardingTest(unittest.TestCase):
    def setUp(self):
        self.server = mock.Mock(return_value=answer("Next: how you work"))
        self.run_of = mock.Mock(return_value=None)
        for owner, name, value in (
            (company, "call_server", self.server),
            (company, "_root", lambda: Path("/nowhere")),
            (company, "_profile", lambda: "default"),
            (turns, "current_run", self.run_of),
        ):
            patch = mock.patch.object(owner, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        self.turn = 0

    def told(self, history=None, child=False):
        self.turn += 1
        said = onboarding.telling(lambda: child)(
            session_id="s", turn_id=f"t{self.turn}", conversation_history=history
        )
        return said["context"] if said else None

    def test_a_step_is_told_once_and_its_end_once(self):
        first = self.told()
        self.assertIn("how you work", first)
        self.assertEqual(self.server.call_args.args[1], "onboarding_note")
        history = [{"role": "user", "content": first}]
        self.assertIsNone(self.told(history))
        self.server.return_value = answer("")
        over = self.told(history)
        self.assertIn("has ended", over)
        self.assertIsNone(self.told([*history, {"role": "user", "content": over}]))

    def test_a_chat_without_a_setup_hears_nothing(self):
        self.server.return_value = answer("")
        self.assertIsNone(self.told())
        self.server.side_effect = OSError("away")
        self.assertIsNone(self.told())

    def test_a_run_and_a_helper_never_ask(self):
        self.assertIsNone(self.told(child=True))
        self.run_of.return_value = {"kind": "routine", "id": "abc"}
        self.assertIsNone(self.told())
        self.server.assert_not_called()

    def test_an_offer_goes_to_the_server_with_its_session(self):
        self.server.return_value = {"ok": True, "asked": True}
        args = {"settings": [{"setting": "advice", "value": "always"}], "reason": "Why"}
        self.assertEqual(
            json.loads(settings_offers.offer_settings(args, session_id="s1")),
            {"ok": True, "asked": True},
        )
        self.assertEqual(self.server.call_args.args[1:], ("offer_settings", "default", args))
        self.assertEqual(self.server.call_args.kwargs, {"session": "s1"})


if __name__ == "__main__":
    unittest.main()
