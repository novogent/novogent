"""What a Bot's tools can do on this machine, and the routines' list, read from a real profile."""

import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "tool_check_routes.py"


class ToolCheckRoutesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        spec = importlib.util.spec_from_file_location("novogent_plugin_tool_check", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)

    def post(self, path: str, **body) -> dict:
        answer = self.client.post(path, json={"profile": "default", **body})
        self.assertEqual(answer.status_code, 200, answer.text)
        return answer.json()

    def test_a_check_answers_for_this_machine_and_leaves_out_what_needs_a_session(self):
        answer = self.post("/tools/check")
        self.assertIs(answer["runs"]["file"], True)
        self.assertNotIn("cronjob", answer["runs"])
        self.assertIsNone(answer["why"])

    def test_a_screen_the_image_cannot_have_is_said_and_never_called_working(self):
        from bots.desktop import runtime

        with (
            mock.patch.object(sys, "platform", "linux"),
            mock.patch.dict(os.environ, {"DISPLAY": "", "WAYLAND_DISPLAY": ""}),
            mock.patch.object(runtime, "missing_binaries", return_value=["Xvnc"]),
            mock.patch.object(runtime, "installable", return_value=False),
        ):
            answer = self.post("/tools/check", explain="computer_use")
        self.assertIs(answer["runs"]["computer_use"], False)
        self.assertIn("HERMES_IMAGE", answer["why"])

    def test_a_tool_hermes_leaves_off_reaches_the_routines_and_leaves_them_again(self):
        from hermes_cli.config import load_config
        from tools.toolsets import _get_platform_tools

        on = lambda: _get_platform_tools(load_config(), "cron", include_default_mcp_servers=False)
        before = on()
        self.assertNotIn("video", before)
        self.assertEqual(self.post("/tools/routines", name="video", enabled=True), {"changed": True})
        self.assertEqual(on(), before | {"video"})
        self.assertEqual(self.post("/tools/routines", name="video", enabled=True), {"changed": False})
        self.assertEqual(self.post("/tools/routines", name="video", enabled=False), {"changed": True})
        self.assertNotIn("video", on())

    def test_routines_without_connections_keep_their_list(self):
        config = self.home / "config.yaml"
        config.write_text("platform_toolsets:\n  cron: [web, no_mcp]\n", encoding="utf-8")
        self.assertEqual(self.post("/tools/routines", name="video", enabled=True), {"changed": False})
        self.assertIn("no_mcp", config.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
