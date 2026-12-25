"""A routine that runs only after changes, on a board and a working folder in a temporary place."""

import contextlib
import io
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from registrations import module, registrations

changes = module("changes")
SCRIPT = "novogent-changes-0123456789abcdef.py"
ASLEEP = {"wakeAgent": False}


class ChangesTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.work = self.home / "work"
        self.work.mkdir()
        (self.home / "scripts").mkdir()
        self.enterContext(mock.patch.dict(os.environ, {
            "HERMES_HOME": str(self.home), "HERMES_KANBAN_DB": str(self.home / "kanban.db"),
        }))
        run = SimpleNamespace(job_id="job1")
        self.enterContext(mock.patch("cron.execution_identity.current_cron_execution", return_value=run))
        self.enterContext(mock.patch("cron.jobs.get_job", return_value={"script": SCRIPT}))
        self.enterContext(mock.patch("hermes_constants.get_hermes_home", return_value=self.home))
        self.goals = self.home / "goals.md"
        self.enterContext(mock.patch.object(changes, "_goals_file", return_value=self.goals))

    def look(self) -> str:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            changes.check(str(self.home / "scripts" / SCRIPT), str(self.work))
        return out.getvalue().strip()

    def assertAsleep(self):
        self.assertEqual(json.loads(self.look()), ASLEEP)

    def add_card(self):
        from hermes_cli import kanban_db
        from hermes_cli.kanban_db_connect import connect_closing

        with connect_closing() as conn:
            kanban_db.create_task(conn, title="A card", assignee="ada")

    def settle(self):
        """The board keeps whole seconds, so the next look starts in a new one."""
        time.sleep(1.1)

    def test_a_day_without_changes_does_not_wake_the_bot(self):
        self.assertIn("first run", self.look())
        changes.finish(completed=True)
        self.assertAsleep()

        (self.work / "plan.md").write_text("new")
        self.assertIn("files", self.look())
        changes.finish(completed=True)
        self.assertAsleep()

        self.settle()
        self.add_card()
        self.goals.write_text("# Goals")
        self.assertIn("the board, goals", self.look())
        self.assertIn(changes.finish, registrations().hooks["on_session_end"])

    def test_the_routines_own_work_is_no_news_to_it(self):
        self.look()
        began = time.time()
        (self.work / "report.md").write_text("mine")
        self.add_card()
        self.goals.write_text("# Goals")
        changes.note(duration_ms=(time.time() - began) * 1000 + 5)
        changes.finish(completed=True)
        self.assertAsleep()
        self.assertIn(changes.note, registrations().hooks["post_tool_call"])

    def test_a_failed_run_leaves_the_change_for_the_next_one(self):
        self.look()
        changes.finish(completed=True)
        (self.work / "plan.md").write_text("new")
        self.look()
        changes.finish(completed=False)
        self.assertIn("files", self.look())

    def test_a_folder_that_is_gone_does_not_stop_the_run(self):
        self.look()
        changes.finish(completed=True)
        self.work.rmdir()
        self.assertIn("could not be told", self.look())


if __name__ == "__main__":
    unittest.main()
