"""When the sign-in to a model account ends: dates only, and none where nobody knows one."""

import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "sign_in_ends_routes.py"
CLAUDE_PLAN = "claude-subscription-directsdk-experimental"
ENDS = 1_800_000_000_000


class SignInEndsTest(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"CLAUDE_CONFIG_DIR": str(self.folder)}))
        self.enterContext(
            mock.patch("agent.anthropic_credentials._read_claude_code_keychain_payload", return_value=None)
        )
        spec = importlib.util.spec_from_file_location("novogent_plugin_sign_in_ends", ROUTES)
        routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(routes)
        app = FastAPI()
        app.include_router(routes.router)
        self.client = TestClient(app)

    def ask(self, *services) -> str:
        return self.client.post("/sign-in-ends", json={"services": list(services)}).text

    def sign_in(self, **login):
        login = {"accessToken": "made-up-access", "refreshToken": "made-up-refresh", "expiresAt": 1, **login}
        (self.folder / ".credentials.json").write_text(json.dumps({"claudeAiOauth": login}))

    def test_the_answer_holds_the_date_and_no_token(self):
        self.sign_in(refreshTokenExpiresAt=ENDS)
        with mock.patch(
            "hermes_cli.auth.get_provider_auth_state",
            return_value={"refresh_token": "made-up", "refresh_expires_at": "2027-01-15T08:00:00+00:00"},
        ):
            answer = self.ask(CLAUDE_PLAN, "nous", "openrouter")
        self.assertEqual(json.loads(answer), {"ends": {CLAUDE_PLAN: ENDS, "nous": ENDS}})
        self.assertNotIn("made-up", answer)

    def test_an_access_tokens_end_is_no_end_of_the_sign_in(self):
        self.sign_in(expiresAt=ENDS)
        with mock.patch(
            "hermes_cli.auth.get_provider_auth_state",
            return_value={"expires_at": "2027-01-15T08:00:00+00:00"},
        ):
            self.assertEqual(json.loads(self.ask(CLAUDE_PLAN, "nous")), {"ends": {}})


if __name__ == "__main__":
    unittest.main()
