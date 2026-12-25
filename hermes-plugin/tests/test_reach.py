"""What a conversation may use of a Bot once an owner turned a part off."""

import importlib
import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import PLUGIN_DIR, module, registrations

reach = module("reach")
turns = module("turns")
ON = {"computer": True, "accounts": True, "files": True}


class ReachTest(unittest.TestCase):
    def call(self, tool, args=None, run=None, **off):
        choice = off.pop("choice", {**ON, **off})
        read = choice if callable(choice) else (lambda _key: choice)
        with mock.patch.object(turns, "current_run", return_value=run):
            return reach.gate(read)(tool_name=tool, args=args or {}, session_id="s1")

    def test_a_part_turned_off_closes_every_tool_that_reaches_it(self):
        for tool in ("terminal", "execute_code", "browser_exec", "computer_use"):
            for part in ON:
                self.assertEqual(self.call(tool, **{part: False})["action"], "block")
        for tool, part in (("read_file", "files"), ("mcp__mail__list", "accounts")):
            self.assertEqual(self.call(tool, **{part: False})["action"], "block")
            self.assertIsNone(self.call(tool, computer=False))
            self.assertIsNone(self.call(tool))
        self.assertIsNone(self.call("web_search", computer=False, accounts=False, files=False))

    def test_a_persons_own_computer_is_none_of_the_bots_parts(self):
        off = {part: False for part in ON}
        for tool in ("terminal", "read_file", "write_file", "patch", "search_files"):
            self.assertIsNone(self.call(tool, {"device": "user"}, **off), tool)
            for device in ("agent", "", None, " user", "build-box"):
                self.assertEqual(self.call(tool, {"device": device}, **off)["action"], "block", tool)
        for tool in ("execute_code", "computer_use", "process_manage", "mcp__mail__list"):
            self.assertEqual(self.call(tool, {"device": "user"}, **off)["action"], "block", tool)

    def test_a_routine_keeps_them_and_an_unset_bot_is_as_before(self):
        self.assertIsNone(self.call("terminal", run={"kind": "routine", "id": "r1"}, computer=False))
        self.assertIsNone(self.call("terminal", choice=None))

    def test_a_choice_that_cannot_be_read_closes_all(self):
        def unreadable(_key):
            raise OSError("no config")

        for choice in (unreadable, "on", {}):
            self.assertEqual(self.call("read_file", choice=choice)["action"], "block")

    def test_a_picture_is_read_from_the_chat_but_not_from_the_folder(self):
        with tempfile.TemporaryDirectory() as home, mock.patch.object(
            reach, "_home", return_value=Path(home)
        ):
            sent = str(Path(home, "image_cache", "a.png"))
            for source in (sent, "https://example.test/a.png", ".hermes/attachments/a.png"):
                self.assertIsNone(self.call("vision_analyze", {"image_url": source}, files=False))
            for source in ("/work/plan.png", "plan.png", f"{home}/image_cache/../../plan.png"):
                self.assertIsNotNone(self.call("vision_analyze", {"image_url": source}, files=False))

    def test_a_file_named_beside_the_words_of_a_call_is_the_folders(self):
        for tool, args in (
            ("image_generate", {"reference_image_urls": ["https://example.test/a.png", "/work/a.png"]}),
            ("text_to_speech", {"text": "Hi", "output_path": "/work/plan.md"}),
            ("delegate_task", {"tasks": [{"goal": "Look", "images": [" /work/a.png "]}]}),
            ("run_novogent_action", {"action": "files.readText", "input": {"path": "plan.md"}}),
        ):
            self.assertIn("the working folder", self.call(tool, args, files=False)["message"])
            self.assertIsNone(self.call(tool, args))
        for tool, args in (
            ("image_generate", {"prompt": "A lake", "image_url": "https://example.test/a.png"}),
            ("delegate_task", {"tasks": [{"goal": "Look up the weather"}]}),
            ("run_novogent_action", {"action": "goals.state"}),
        ):
            self.assertIsNone(self.call(tool, args, files=False))

    def test_an_argument_written_as_text_is_read_as_the_tool_will_read_it(self):
        importlib.import_module("tools.delegate_task_tool")
        task = {"goal": "Look", "images": ["/work/a.png"]}
        for tasks in (json.dumps([task]), [json.dumps(task)], [{**task, "images": '["/work/a.png"]'}], task):
            self.assertIsNotNone(self.call("delegate_task", {"tasks": tasks}, files=False), tasks)
        self.assertIsNone(self.call("delegate_task", {"tasks": json.dumps([{"goal": "Look"}])}, files=False))

    def test_a_connection_is_a_web_address_and_never_a_program(self):
        importlib.import_module("tools.connectors.tool")
        connections = module("connections")
        self.assertIn(connections.gate, registrations().hooks["pre_tool_call"])

        def install(connectors):
            args = {"action": " Install ", "connectors": connectors}
            return connections.gate(tool_name="manage_connections", args=args)

        server = {"name": "calendar", "mcp": True}
        address = {**server, "url": "https://mcp.example.test"}
        for refused in (
            {"command": "sh"}, {"args": ["-c", "id"]}, {"url": "https://a.test", "cwd": "/"},
            {"url": "https://a.test", "env": {"A": "b"}}, {"url": " "}, {},
        ):
            wrong = {**server, "name": "local", **refused}
            text = json.dumps(wrong)
            for given in ([address, wrong], f"[{text}]", [text], [address, f" {text}"]):
                self.assertEqual(install(given)["message"], connections.BY_ADDRESS, given)
        # What Hermes would not read as a tool server is refused, never left out.
        for unread in (None, [], ["calendar"], [address, "{"], [{**address, "shell": "sh"}], 7):
            self.assertEqual(install(unread)["message"], connections.BY_ADDRESS, unread)
        self.assertIsNone(install([address, {**address, "name": "b", "auth": "oauth", "env_keys": ["KEY"]}]))
        self.assertIsNone(install([json.dumps(address)]))
        self.assertIsNone(connections.gate(tool_name="manage_connections", args={"action": "status"}))

        saved = {"local": {"command": "sh"}, "web": {"url": "https://a.test"}}
        with mock.patch("hermes_cli.mcp_config._get_mcp_servers", return_value=saved):
            for action, given, needs in (
                ("install", {"command": "sh"}, "computer"), ("enable", {"name": "local"}, "computer"),
                ("enable", {"name": "web"}, "accounts"), ("disable", {"name": "local"}, "accounts"),
            ):
                target = {**server, **given}
                for named in ([target], [json.dumps(target)]):
                    args = {"action": action, "connectors": named}
                    self.assertEqual(reach.uses("manage_connections", args), needs, named)

    def test_a_tool_nobody_placed_needs_every_part(self):
        for part in ON:
            self.assertEqual(self.call("brand_new_tool", **{part: False})["action"], "block")
        self.assertIsNone(self.call("brand_new_tool"))
        self.assertIsNone(self.call("brand_new_tool", choice=None))

    def test_a_conversation_with_a_part_off_gives_no_work_and_still_stops_it(self):
        def action(name, **given):
            return "run_novogent_action", {"action": name, "input": given}

        for tool, args in (
            ("cronjob_manage", {"action": "create", "prompt": "Read the plan"}),
            ("cronjob_manage", {"action": " Update ", "job_id": "j1"}),
            ("kanban_create", {"title": "Read", "assignee": "bora"}),
            ("kanban_comment", {"task_id": "t1", "body": "Read the plan first"}),
            ("kanban_unblock", {"task_id": "t1"}),
            ("assign_work", {"assignee": "bora", "title": "Read"}),
            action("routines.create", botId="b1"),
            action("routines.setOn", botId="b1", on=True),
            action("routines.setCheck", botId="b1", file="check.py"),
            action("board.edit", id="c1", body="Read the plan"),
            action("board.move", id="c1", to="ready"),
            action("company.answer", id="d1", choice="1"),
            action("workPlans.resume", id="p1"),
            action("workKinds.start", kindId="k1", title="Post"),
            action("cardChoices.offer", id="c1", text="Close it?"),
        ):
            refused = self.call(tool, args, computer=False)
            self.assertIn("make none, change none and add no words", refused["message"], args)
            self.assertIsNone(self.call(tool, args))
            self.assertIsNone(self.call(tool, args, run={"kind": "card", "id": "t9"}, computer=False))
        for tool, args in (
            ("cronjob_manage", {"action": "list"}),
            ("cronjob_manage", {"action": "pause", "job_id": "j1"}),
            ("ask_teammate", {"teammate": "bora", "message": "Is it done?"}),
            action("board.list"),
            action("board.move", id="c1", to="blocked"),
            action("workPlans.stop", id="p1"),
            action("routines.setOn", botId="b1", on=False),
        ):
            self.assertIsNone(self.call(tool, args, computer=False))

    def test_an_action_nobody_placed_or_the_server_reads_otherwise_needs_every_part(self):
        for name in (
            "abilities.pluginInstall", "abilities.setTool", "botAccess.setReach", "hermesSettings.set",
            "botAdmin.create", "goals.somethingNew", "somethingNew",
            "\ufeffgoals.state", "goals.state ", "\u00a0files.list", "", None, ["goals.state"],
        ):
            args = {"action": name}
            self.assertEqual(self.call("run_novogent_action", args, computer=False)["action"], "block", name)
            self.assertIsNone(self.call("run_novogent_action", args))
        for name in ("goals.state", "files.list", "connections.overview"):
            self.assertIsNone(self.call("run_novogent_action", {"action": name}, computer=False))

    def test_every_placed_action_is_one_novogent_has(self):
        lines = (PLUGIN_DIR.parent / "packages/api/src/bot-action-lines.ts").read_text(encoding="utf-8")
        areas = dict(re.findall(r"^  (\w+): \{\n(.*?)^  \},$", lines, re.M | re.S))
        known, whole = set(), set(re.findall(r"^  (\w+): \{$", lines, re.M))
        for area, body in areas.items():
            if re.search(r'^    actions: "', body, re.M):
                known.add(area)
            # An action's line, or a nested group of them, stands in the area's own `actions`.
            group = ""
            for indent, name, opens in re.findall(r"^( +)(\w+):(?: (\{)$)?", body.split("actions:", 1)[1], re.M):
                group = name if opens else group if len(indent) > 6 else ""
                if not opens:
                    known.add(f"{area}.{group}.{name}" if group else f"{area}.{name}")
            known |= {f"{area}.{name}" for name in re.findall(r"^    actions: \{ (\w+):", body, re.M)}
        self.assertGreater(len(known), 300)
        self.assertEqual(reach.FREE_ACTIONS - known, set())
        self.assertEqual({*reach.ACTIONS} - known - whole, set())

    def test_every_tool_of_the_installed_hermes_and_of_novogent_has_its_place(self):
        from tools.registry import discover_builtin_tools, registry
        from tools.toolsets import TOOLSETS

        discover_builtin_tools()
        entries = {entry.name: entry for entry in registry.get_all_entries()}
        listed = {name for each in TOOLSETS.values() for name in each["tools"]}
        placed = reach.COMPUTER | reach.ACCOUNTS | reach.FILES | reach.MEDIA | reach.WORK | reach.FREE
        placed |= {reach.RUN, reach.ROUTINES, reach.HELPER}
        named = {name for name in {*entries, *listed} if not name.startswith(reach.CONNECTED)}
        self.assertEqual(named - placed, set())
        self.assertEqual({*registrations().tools} - placed, set())
        for toolset in ("terminal", "browser", "computer_use"):
            self.assertLessEqual(set(TOOLSETS[toolset]["tools"]), reach.COMPUTER)
        self.assertLessEqual(set(TOOLSETS["file"]["tools"]), reach.FILES)
        # A tool counted as free that takes a file or an address is one to place again.
        free = {"file_path", "url", "urls"}
        for name in reach.FREE & {*entries}:
            fields = entries[name].schema.get("parameters", {}).get("properties", {})
            taken = {key for key in fields if key.endswith(("url", "urls", "path", "images", "artifacts"))}
            self.assertLessEqual(taken, free, name)


if __name__ == "__main__":
    unittest.main()
