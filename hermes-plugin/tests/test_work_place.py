"""The rule that Bots work only on their own computer: each way out it refuses, on Hermes's own code.

Hermes's readers of the place, the browser and the container runtime run as installed, on a home in a
temporary folder with fake keys and addresses, so a Hermes that moves one of them fails here.
"""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module, registrations

work_place = module("work_place")
notes = module("notes")

# Whatever the machine that runs the tests has set must not decide what they find.
FROM_OUTSIDE = (
    "TERMINAL_ENV", "BROWSER_CDP_URL", "BU_CDP_WS", "BU_CDP_URL", "BU_AUTOSPAWN",
    "BROWSER_USE_API_KEY", "BROWSERBASE_API_KEY", "BROWSERBASE_PROJECT_ID", "FIRECRAWL_API_KEY",
)


class WorkPlaceTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        kept = {key: value for key, value in os.environ.items() if key not in FROM_OUTSIDE}
        self.enterContext(mock.patch.dict(os.environ, {**kept, "HERMES_HOME": str(self.root)}, clear=True))
        self.configure({"browser": {"cloud_provider": "local"}})
        self.rule('{"value": "one"}')

    def rule(self, text: str):
        (self.root / "novogent").mkdir(exist_ok=True)
        (self.root / "novogent" / work_place.RULE_FILE).write_text(text, encoding="utf-8")

    def configure(self, config: dict, env: str = ""):
        # JSON is YAML, and Hermes reads its own keys from the profile's .env.
        (self.root / "config.yaml").write_text(json.dumps(config), encoding="utf-8")
        (self.root / ".env").write_text(env, encoding="utf-8")

    def refusal(self, tool: str, args=None, place: str = "local") -> str | None:
        with mock.patch.dict(os.environ, {"TERMINAL_ENV": place}):
            verdict = work_place.check(self.root, tool, args or {}, "task")
        return verdict and verdict["message"]

    def bound(self):
        """The home's own files as Hermes binds them for a profile's turn."""
        from tui_gateway.launch_profile_policy import profile_config_scope

        return profile_config_scope(self.root, launch_home=self.root.parent)

    def test_without_the_rule_nothing_is_refused_and_what_cannot_be_read_is(self):
        for off in ('{"value": "people"}', None):
            self.rule(off) if off else (self.root / "novogent" / work_place.RULE_FILE).unlink()
            self.assertIsNone(self.refusal("terminal", {"command": "ls", "device": "build-box"}, "ssh"))
            self.assertIsNone(self.refusal("terminal", {"command": "ls", "device": "user"}))
            kept = {"command": "serve", "device": "user", "background": True}
            self.assertEqual(self.refusal("terminal", kept), work_place.NO_BACKGROUND)
            self.assertIsNone(self.refusal("terminal", {**kept, "device": "agent"}))
        for broken in ("", "[]", '{"value": "elsewhere"}'):
            self.rule(broken)
            self.assertEqual(self.refusal("read_file", {"path": "a"}), work_place.UNREADABLE)
            self.assertIsNone(self.refusal("web_search", {"query": "a"}))

    def test_a_helper_gets_no_persons_computer_and_keeps_the_bots_own(self):
        from agent.delegation_context import delegated_child_context

        self.rule('{"value": "people"}')
        with delegated_child_context("child"):
            for tool in ("terminal", "read_file", "write_file", "patch", "search_files"):
                self.assertEqual(self.refusal(tool, {"device": "user"}), work_place.NO_HELPER, tool)
                self.assertIsNone(self.refusal(tool, {"device": "agent"}), tool)
        self.assertIsNone(self.refusal("terminal", {"command": "ls", "device": "user"}))

    def test_the_workspaces_computers_only_refuses_a_persons_own_and_nothing_else(self):
        self.rule('{"value": "workspace"}')
        for tool in ("terminal", "read_file", "write_file", "patch", "search_files", "computer_use"):
            self.assertIn("person's computer", self.refusal(tool, {"device": "user"}) or "", tool)
        for tool, args, place in (
            ("terminal", {"command": "ls"}, "ssh"),
            ("terminal", {"command": "ls", "device": "build-box"}, "local"),
            ("web_extract", {}, "local"),
        ):
            self.assertIsNone(self.refusal(tool, args, place), tool)

    def test_the_bots_own_computer_stays_open(self):
        for tool, args in (
            ("terminal", {"command": "ls"}),
            ("terminal", {"command": "ls", "device": "agent"}),
            ("write_file", {"path": "a", "content": "b"}),
            ("execute_code", {"code": "1"}),
            ("web_search", {"query": "a"}),
            ("kanban_list", {}),
        ):
            self.assertIsNone(self.refusal(tool, args), tool)

    def test_another_computer_named_in_the_call_is_refused(self):
        for tool in ("terminal", "read_file", "write_file", "patch", "search_files", "computer_use"):
            for device in ("user", "build-box"):
                self.assertIn("names another computer", self.refusal(tool, {"device": device}) or "", tool)

    def test_another_place_for_commands_is_refused_except_to_end_what_runs_there(self):
        for place in ("ssh", "modal", "daytona", "vercel_sandbox", "a-plugins-own"):
            for tool in ("terminal", "execute_code", "read_file", "patch", "browser_exec", "computer_use"):
                self.assertIn(place, self.refusal(tool, {}, place) or "", tool)
        self.assertIsNone(self.refusal("process_manage", {"action": "kill", "session_id": "p"}, "ssh"))
        self.assertIsNotNone(self.refusal("process_manage", {"action": "write", "data": "a"}, "ssh"))

    def test_a_task_moved_to_another_place_is_refused_whatever_the_profile_says(self):
        from tools.terminal_tool import clear_task_env_overrides, register_task_env_overrides

        register_task_env_overrides("task", {"env_type": "ssh"})
        self.addCleanup(clear_task_env_overrides, "task")
        self.assertIn("ssh", self.refusal("terminal", {"command": "ls"}) or "")

    def test_a_container_passes_only_while_its_daemon_is_on_this_computer(self):
        import terminal_backends.docker as docker
        import terminal_backends.remote_common as remote

        def answers(runtime, said, code=0):
            done = subprocess.CompletedProcess([], code, stdout=said, stderr="")
            return (
                mock.patch.object(docker, "find_docker", lambda: runtime),
                mock.patch.object(remote, "run_capture", lambda *_a, **_k: done),
            )

        for runtime, said, code, here in (
            ("/bin/docker", "unix:///var/run/docker.sock\n", 0, True),
            ("/bin/docker", "ssh://someone@build.example\n", 0, False),
            ("/bin/docker", "tcp://build.example:2376\n", 0, False),
            ("/bin/docker", "", 1, False),
            (None, "", 0, False),
        ):
            found, ran = answers(runtime, said, code)
            with found, ran:
                self.assertEqual(self.refusal("terminal", {"command": "ls"}, "docker") is None, here, said)
        for platform, said, here in (("linux", "false\n", True), ("linux", "true\n", False), ("darwin", "false\n", False)):
            found, ran = answers("/bin/podman", said)
            with found, ran, mock.patch.object(work_place.sys, "platform", platform):
                self.assertEqual(self.refusal("terminal", {"command": "ls"}, "docker") is None, here)

    def test_a_cloud_browser_hermes_picks_by_itself_from_a_key_is_refused(self):
        with self.bound():
            self.assertIsNone(self.refusal("browser_exec", {"code": "1"}))
        # No provider named: Hermes looks for a key, and its browser tool does so once more.
        for config in ({}, {"browser": {"cloud_provider": ""}}):
            self.configure(config, "BROWSER_USE_API_KEY=not-a-key\n")
            with self.bound():
                self.assertIn("cloud", self.refusal("browser_exec", {"code": "1"}) or "", config)

    def test_an_outside_browser_is_refused_a_loopback_address_too(self):
        with mock.patch.dict(os.environ, {"BU_CDP_URL": "http://127.0.0.1:9222"}), self.bound():
            self.assertIn("connects to", self.refusal("browser_cdp", {"method": "a"}) or "")
        self.configure({"browser": {"cloud_provider": "local", "cdp_url": "http://127.0.0.1:9222"}})
        with self.bound():
            self.assertIn("connects to", self.refusal("browser_exec", {"code": "1"}) or "")

    def test_page_readers_and_agents_outside_are_refused(self):
        for tool in ("web_extract", "a2a_call", "a2a_orchestrate"):
            self.assertIsNotNone(self.refusal(tool, {}), tool)

    def test_what_hermes_cannot_tell_is_refused_and_nothing_raises(self):
        with mock.patch.object(work_place, "command_place", side_effect=RuntimeError("moved")):
            self.assertIn(work_place.UNKNOWN, self.refusal("terminal", {"command": "ls"}) or "")
        with mock.patch.object(module("company"), "_root", side_effect=RuntimeError("no home")):
            self.assertEqual(work_place.gate("terminal", {})["message"], work_place.UNREADABLE)

    def test_the_gate_runs_before_every_tool_and_the_rule_is_told_once(self):
        hooks = registrations().hooks
        self.assertIn(work_place.gate, hooks["pre_tool_call"])
        self.assertIn(work_place.tell, hooks["pre_llm_call"])
        with mock.patch.object(module("company"), "_root", return_value=self.root):
            first = work_place.tell(conversation_history=[])
            held = [{"role": "user", "content": first["context"]}]
            self.assertIn(work_place.TOLD, first["context"])
            self.assertIsNone(work_place.tell(conversation_history=held))
            self.rule('{"value": "workspace"}')
            self.assertIn(work_place.TOLD_WORKSPACE, work_place.tell(conversation_history=held)["context"])
            self.rule('{"value": "people"}')
            self.assertIn(work_place.LIFTED, work_place.tell(conversation_history=held)["context"])
            self.assertIsNone(work_place.tell(conversation_history=[]))


class SurveyTest(unittest.TestCase):
    def test_the_preview_names_the_place_the_browser_and_the_machines_of_each_bot(self):
        import importlib.util

        from fastapi import FastAPI
        from fastapi.testclient import TestClient

        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        kept = {key: value for key, value in os.environ.items() if key not in FROM_OUTSIDE}
        self.enterContext(mock.patch.dict(os.environ, {**kept, "HERMES_HOME": str(root)}, clear=True))
        (root / "config.yaml").write_text('{"browser": {"cloud_provider": "local"}}', encoding="utf-8")
        away = root / "profiles" / "away"
        away.mkdir(parents=True)
        (away / "config.yaml").write_text(
            '{"terminal": {"backend": "ssh"}, "plugins": {"enabled": ["novogent"]}}', encoding="utf-8"
        )
        (away / ".env").write_text("BROWSER_USE_API_KEY=not-a-key\n", encoding="utf-8")
        (root / "gateway-connections.json").write_text(json.dumps({"connections": [
            {"kind": "ssh", "id": "build-box", "host": "ssh.example", "user": "someone", "label": "Build box", "agentExec": True},
        ]}), encoding="utf-8")
        routes = Path(work_place.__file__).with_name("dashboard") / "work_place_routes.py"
        spec = importlib.util.spec_from_file_location("novogent_plugin_work_place_routes", routes)
        loaded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(loaded)
        app = FastAPI()
        app.include_router(loaded.router)
        answer = TestClient(app).post(
            "/work-place/survey", json={"profiles": ["default", "away", "no-such-bot"]}
        ).json()
        self.assertEqual(answer["bots"], {
            "default": {"place": "local", "commands": False, "browser": False, "gated": False},
            "away": {"place": "ssh", "commands": True, "browser": True, "gated": True},
            "no-such-bot": {"place": None, "commands": None, "browser": None, "gated": None},
        })
        self.assertEqual(answer["machines"], ["Build box"])


if __name__ == "__main__":
    unittest.main()
