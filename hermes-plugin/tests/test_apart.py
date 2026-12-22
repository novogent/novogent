"""What a Bot several people work with may not read or write with Hermes's own tools."""

import tempfile
import unittest
from pathlib import Path
from unittest import mock

from registrations import module

apart = module("apart")
company = module("company")
ALLOWED = {"ok": True, "result": {"allowed": True}}


class ApartTest(unittest.TestCase):
    # Where Hermes makes this Bot's new skills, when that is not its own folder.
    new_skills = None

    def call(self, tool, mark="on", answer=ALLOWED, args=None):
        """The gate's verdict; the Bot's own skill is `mine`, and `pricing` one every Bot reads."""
        read = mark if callable(mark) else (lambda _key: mark)
        own, shared = Path("/srv/ada/skills"), Path("/srv/work/skills")
        found = {"mine": {"path": own / "mine"}, "pricing": {"path": shared / "pricing"}}
        with mock.patch.object(company, "call_server", return_value=answer) as self.server, mock.patch.object(
            company, "is_open", return_value=True
        ), mock.patch("tools.skill_manager_tool._skills_dir", return_value=own), mock.patch(
            "tools.skill_manager_tool._find_skill", side_effect=found.get
        ), mock.patch("agent.skill_utils.get_skill_create_dir", return_value=self.new_skills):
            args = {"operations": [{"name": "mine"}]} if args is None else args
            return apart.gate(read)(tool_name=tool, args=args, session_id="s1", turn_id="t1")

    def test_other_sessions_and_shared_notes_stay_closed_once_the_mark_is_there(self):
        def unreadable(_key):
            raise OSError("no config")

        for mark in ("preparing", "on", unreadable):
            for tool in ("session_search", "memory"):
                self.assertEqual(self.call(tool, mark)["action"], "block")
        self.assertIsNone(self.call("session_search", None))
        self.assertIsNone(self.call("terminal"))

    def test_a_conversation_from_a_messaging_app_is_held_apart_without_the_mark(self):
        from gateway.session_context import clear_session_vars, set_session_vars

        def within(tool, answer=ALLOWED, **session):
            tokens = set_session_vars(**session)
            try:
                return self.call(tool, None, answer)
            finally:
                clear_session_vars(tokens)

        for session in ({"platform": "telegram"}, {"platform": "whatsapp"}, {"source": "someapp"}):
            for tool in ("session_search", "memory"):
                self.assertIn("messaging app", within(tool, **session)["message"])
        refused = within("skill_manage", {"ok": False, "error": "Nobody asked."}, platform="telegram")
        self.assertEqual(refused["message"], "Nobody asked.")
        for source in ("desktop", "tui", "local", "bot_room", ""):
            self.assertIsNone(within("memory", source=source))

    def test_a_skill_everyone_gets_changes_only_when_the_server_says_so(self):
        self.assertIsNone(self.call("skill_manage"))
        self.assertEqual(self.server.call_args.args[1], "may_teach")
        refused = self.call("skill_manage", answer={"ok": False, "error": "Only a manager."})
        self.assertEqual(refused, {"action": "block", "message": "Only a manager."})
        self.assertEqual(self.server.call_args.args[3], {"company": False})
        self.assertIsNone(self.call("skill_manage", mark=None))
        self.server.assert_not_called()

    def test_a_skill_of_the_company_is_asked_about_for_every_bot(self):
        refusal = {"ok": False, "error": "Only an owner."}

        def change(*names, answer=refusal):
            args = {"operations": [{"name": name} for name in names]}
            return self.call("skill_manage", None, answer, args)

        self.assertIsNone(change("mine", "new"))
        self.server.assert_not_called()
        self.assertEqual(change("mine", "pricing")["message"], "Only an owner.")
        self.assertEqual(self.server.call_args.args[3], {"company": True})
        self.assertIsNone(change("pricing", answer=ALLOWED))
        self.new_skills = Path("/srv/work/skills")
        self.assertEqual(change("new")["message"], "Only an owner.")
        # What cannot be read counts as the company's.
        self.assertEqual(self.call("skill_manage", None, refusal, {"operations": "x"})["action"], "block")

    def test_a_file_tool_changes_no_skill_others_read(self):
        base = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        home, work = base / "home", base / "work"
        for folder in (home / "skills" / "mine", work / "skills" / "pricing", work / "bots"):
            folder.mkdir(parents=True)
        (work / "way").symlink_to(work / "skills")
        (home / "config.yaml").write_text(f"skills:\n  external_dirs:\n    - {work}/skills\n", encoding="utf-8")
        self.enterContext(mock.patch.dict("os.environ", {"HERMES_HOME": str(home), "TERMINAL_CWD": str(work)}))

        def call(tool, args, mark=None):
            return apart.gate(lambda _key: mark)(tool_name=tool, args=args, task_id="skill-files")

        refused = {"action": "block", "message": apart.WITH_SKILL_MANAGE}
        company_file = "skills/pricing/SKILL.md"
        linked, new = "way/pricing/scripts/new.py", "bots/../skills/new/SKILL.md"
        for name in (company_file, f"{work}/{company_file}", linked, new):
            self.assertEqual(call("write_file", {"path": name, "content": "x"}), refused, name)
            self.assertEqual(call("patch", {"path": name, "old_string": "a", "new_string": "b"}), refused, name)
        if (work / "SKILLS").exists():
            self.assertEqual(call("write_file", {"path": company_file.upper(), "content": "x"}), refused)
        update = "*** Update File: bots/a.md\n+x\n"
        for step in (f"*** Add File: {company_file}\n+x", f"*** Delete File: {company_file}",
                     f"*** Move File: bots/a.md -> {company_file}", f"***Move File: {company_file} -> bots/a.md"):
            self.assertEqual(call("patch", {"patch": f"*** Begin Patch\n{update}{step}\n*** End Patch"}), refused, step)
        self.assertIsNone(call("patch", {"patch": f"*** Begin Patch\n{update}*** End Patch"}))
        self.assertIsNone(call("write_file", {"path": "bots/skills/SKILL.md", "content": "x"}, "on"))
        self.assertIsNone(call("read_file", {"path": company_file}, "on"))
        # The Bot's own reach everybody's sessions once several people work with it.
        own = {"path": f"{home}/skills/mine/SKILL.md", "content": "x"}
        self.assertIsNone(call("write_file", own))
        self.assertEqual(call("write_file", own, "on"), refused)
        # In a container only what lies in the folder mounted there is the company's.
        with mock.patch("terminal_backends.workspace_paths._uses_container_paths", return_value=True), mock.patch(
            "tools.terminal_tool._resolve_task_host_cwd", side_effect=lambda *_: mounted
        ):
            for mounted, verdict in ((str(work), refused), (None, None)):
                self.assertEqual(call("write_file", {"path": f"/workspace/{company_file}", "content": "x"}), verdict)


if __name__ == "__main__":
    unittest.main()
