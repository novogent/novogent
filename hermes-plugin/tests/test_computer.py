"""The takeover request tool: its schema, the route it calls and what a Bot reads when it fails."""

import importlib
import importlib.util
import json
import sys
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", PLUGIN_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


computer = load("computer")
channel = load("channel")


def hermes(name):
    """Hermes's own module. The tests run from the plugin folder, whose `bots.py` then shadows
    Hermes's `bots` package; Hermes loads the plugin as `hermes_plugins.novogent`, so the hook does
    not meet that."""
    shadowing = [entry for entry in sys.path if Path(entry or ".").resolve() == PLUGIN_DIR]
    for entry in shadowing:
        sys.path.remove(entry)
    if not hasattr(sys.modules.get("bots"), "__path__"):
        sys.modules.pop("bots", None)
    try:
        return importlib.import_module(name)
    finally:
        sys.path[:0] = shadowing


class ComputerTest(unittest.TestCase):
    def test_the_schema_needs_the_step_and_takes_only_its_detail_besides(self):
        parameters = computer.ASK_TO_TAKE_OVER["parameters"]
        self.assertEqual(parameters["required"], ["step"])
        self.assertEqual(set(parameters["properties"]), {"step", "detail", "site"})
        self.assertFalse(parameters["additionalProperties"])
        self.assertEqual(computer.ASK_TO_TAKE_OVER["name"], "ask_to_take_over")

    def test_a_request_goes_to_its_route_with_the_profile_and_comes_back_as_the_server_said(self):
        calls = []

        def call(root, tool, profile, args, *, session):
            calls.append((root, tool, profile, args, session))
            return {"ok": True, "result": {"id": "d1", "message": "End this turn now."}}

        root = Path("/nowhere")
        answer = computer.ask(root, "ada", {"step": "Sign in"}, call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": True, "result": {"id": "d1", "message": "End this turn now."}})
        self.assertEqual(calls, [(root, "ask_to_take_over", "ada", {"step": "Sign in"}, None)])

    def test_an_unreachable_server_tells_the_bot_to_ask_in_its_reply(self):
        def call(*_args, session):
            return {"ok": False, "error": channel.UNREACHABLE}

        answer = computer.ask(Path("/nowhere"), "ada", {"step": "x"}, call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": False, "error": computer.UNASKED})
        self.assertIn("nobody was asked", json.dumps(answer))

    def test_a_refusal_keeps_the_servers_words(self):
        def call(*_args, session):
            return {"ok": False, "error": "step: missing"}

        answer = computer.ask(Path("/nowhere"), "ada", {}, call, channel.UNREACHABLE)
        self.assertEqual(answer, {"ok": False, "error": "step: missing"})


class Screen:
    """A Bot's screen on a Linux machine with a desktop of its own, as `HermesScreen` reports it."""

    def __init__(self, window=True, starts=True, fails=None):
        self.window, self.starts, self.fails = window, starts, fails
        self.up = False
        self.started = 0

    def on_desktop(self):
        return True

    def on_host(self):
        return True

    def opens_window(self):
        return self.window

    def running(self):
        return self.up

    def starts_when_needed(self):
        return self.starts

    def start(self):
        self.started += 1
        if self.fails:
            raise RuntimeError(self.fails)
        self.up = True


class OwnScreenTest(unittest.TestCase):
    def test_the_bots_screen_comes_up_before_a_visible_browser_and_the_call_runs(self):
        screen = Screen()
        self.assertIsNone(computer.screen_verdict("browser_exec", screen))
        self.assertEqual(screen.started, 1)
        self.assertIsNone(computer.screen_verdict("browser_exec", screen))
        self.assertEqual(screen.started, 1)

    def test_a_screen_that_cannot_start_refuses_the_call_with_hermess_reason(self):
        screen = Screen(fails="Bot Desktop needs Xvnc on the gateway host.")
        verdict = computer.screen_verdict("computer_use", screen)
        self.assertEqual(verdict["action"], "block")
        self.assertIn("Bot Desktop needs Xvnc on the gateway host.", verdict["message"])

    def test_a_hidden_browser_and_other_tools_reach_no_screen_and_start_nothing(self):
        screen = Screen(window=False)
        self.assertIsNone(computer.screen_verdict("browser_exec", screen))
        self.assertIsNone(computer.screen_verdict("terminal", Screen()))
        self.assertEqual(screen.started, 0)

    def test_an_off_computer_blocks_the_call_without_overriding_the_start_setting(self):
        screen = Screen(starts=False)
        self.assertEqual(
            computer.screen_verdict("computer_use", screen),
            {"action": "block", "message": computer.OFF},
        )
        self.assertEqual(screen.started, 0)

    def test_the_installed_hermes_has_what_the_hook_reads(self):
        placement, runtime = hermes("bots.desktop.placement"), hermes("bots.desktop.runtime")
        session_cdp, session_cloud = hermes("browser.session_cdp"), hermes("browser.session_cloud")
        config = hermes("hermes_cli.config")
        self.assertEqual(placement.GATEWAY, "gateway")
        for module, names in (
            (placement, ["resolve"]),
            (runtime, ["is_running", "start"]),
            (session_cdp, ["get_cdp_override_raw"]),
            (session_cloud, ["get_browser_engine", "get_cloud_provider", "is_headed_mode"]),
            (config, ["load_config_readonly"]),
        ):
            for name in names:
                self.assertTrue(callable(getattr(module, name, None)), f"{module.__name__}.{name}")


if __name__ == "__main__":
    unittest.main()
