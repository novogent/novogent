"""With only plans allowed, a request to a service billed per call is refused before it is sent."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module, registrations


class PlansOnlyTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "novogent").mkdir()
        patch = mock.patch("hermes_constants.get_default_hermes_root", return_value=self.root)
        patch.start()
        self.addCleanup(patch.stop)
        self.plans = module("plans_only")

    def allow(self, value):
        (self.root / "novogent" / self.plans.PLANS_FILE).write_text(json.dumps(value))

    def test_only_a_service_a_plan_covers_is_asked(self):
        from hermes_cli.middleware import RequestBlocked

        self.allow({"services": ["openai-codex"], "addresses": ["http://192.168.1.20:11434/v1"]})
        gate = registrations().middleware["llm_request"][0]
        self.assertIsNone(gate(provider="openai-codex", base_url="https://chatgpt.com/x"))
        self.assertIsNone(gate(provider="custom", base_url="http://192.168.1.20:11434/v1/"))
        with self.assertRaisesRegex(RequestBlocked, "openrouter is billed for each call"):
            gate(provider="openrouter", base_url="https://openrouter.ai/api/v1")
        with self.assertRaises(RequestBlocked):
            gate(provider="custom", base_url="https://api.example.com/v1")

    def test_every_service_is_asked_while_the_switch_is_off(self):
        self.assertFalse(self.plans.refused("openrouter"))
        self.allow(None)
        self.assertFalse(self.plans.refused("openrouter"))


if __name__ == "__main__":
    unittest.main()
