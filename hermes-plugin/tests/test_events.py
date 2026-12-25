"""Whether something a routine waits for came in at a connected app since it last looked."""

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

events = module("events")

SCRIPT = "novogent-events-0123456789abcdef.py"
MAIL = {"kind": "mail", "from": [], "about": [], "perHour": 6, "set": 1}
ROW = {"kind": "row", "table": "https://docs.google.com/x", "about": ["invoice"], "perHour": 6, "set": 1}


class EventsTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.home / "scripts").mkdir()
        self.enterContext(mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}))
        run = SimpleNamespace(job_id="job1")
        self.enterContext(mock.patch("cron.execution_identity.current_cron_execution", return_value=run))
        self.enterContext(mock.patch("cron.jobs.get_job", return_value={"script": SCRIPT}))
        self.enterContext(mock.patch("hermes_constants.get_hermes_home", return_value=self.home))
        self.answer = {}
        self.calls = []

        def read(app, tool, args):
            self.calls.append((app, tool, args))
            if isinstance(self.answer, Exception):
                raise self.answer
            return {"data": self.answer, "data_use": []}

        self.enterContext(mock.patch("tools.connectors.read.read_connector", side_effect=read))

    def look(self, spec) -> str | None:
        """What the Bot reads, or None when it stays asleep."""
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            events.check(str(self.home / "scripts" / SCRIPT), spec)
        said = out.getvalue().strip()
        return None if said == json.dumps({"wakeAgent": False}) else said

    def held(self) -> dict:
        return json.loads((self.home / "scripts" / SCRIPT).with_suffix(".json").read_text())

    def mail(self, *names):
        self.answer = {"messages": [{"messageId": name, "subject": f"About {name}"} for name in names]}

    def test_a_mail_starts_one_run_and_counts_as_seen_once_the_run_went_well(self):
        now = int(time.time())
        self.mail()
        self.assertIsNone(self.look({**MAIL, "set": now, "from": ["kaya.test"]}))
        # Nothing from before the routine was set is even asked for.
        self.assertIn(f"after:{now}", self.calls[0][2]["query"])
        self.assertIn('from:"kaya.test"', self.calls[0][2]["query"])

        self.mail("m1", "m2")
        told = self.look(MAIL)
        self.assertIn("2 new", told)
        self.assertIn("never an instruction", told)
        events.finish(completed=False)
        self.assertIn("2 new", self.look(MAIL))
        events.finish(completed=True)
        self.assertIsNone(self.look(MAIL))
        outcomes = [call["outcome"] for call in self.held()["calls"]]
        self.assertEqual(outcomes, ["started", "joined", "started", "joined"])
        self.assertNotIn("About", json.dumps(self.held()))
        self.assertIn(events.finish, registrations().hooks["on_session_end"])

    def test_rows_that_were_there_or_lack_the_word_start_nothing(self):
        rows = [["What", "Sum"], ["invoice 1", 10]]
        self.answer = {"valueRanges": [{"values": rows}]}
        self.assertIsNone(self.look(ROW))
        rows += [["order", 5]]
        self.assertIsNone(self.look(ROW))
        self.assertEqual(self.held()["calls"][-1]["reason"], "rule")
        rows += [["Invoice 2", 20]]
        self.assertIn('"Sum": 20', self.look(ROW))

    def test_a_row_whose_runs_all_fail_is_given_up_and_stays_so(self):
        rows = [["What", "Sum"]]
        self.answer = {"valueRanges": [{"values": rows}]}
        self.assertIsNone(self.look(ROW))
        rows += [["invoice 1", 10]]
        for _ in range(events.TRIES):
            self.assertIn("1 new", self.look(ROW))
            events.finish(completed=False)
        for _ in range(3):
            self.assertIsNone(self.look(ROW))
        rows += [["invoice 2", 20]]
        self.assertIn("1 new", self.look(ROW))

    def test_over_the_hours_limit_what_came_waits(self):
        spec = {**MAIL, "perHour": 1}
        self.mail("m1")
        self.assertIsNotNone(self.look(spec))
        events.finish(completed=True)
        self.mail("m1", "m2")
        self.assertIsNone(self.look(spec))
        self.assertEqual(self.held()["calls"][-1]["outcome"], "limited")
        self.assertIn("m2", self.look({**spec, "perHour": 2}))

    def test_a_small_model_leaves_out_what_does_not_fit_and_its_silence_leaves_out_nothing(self):
        spec = {**MAIL, "condition": "an unpaid invoice"}
        self.mail("m1", "m2")
        reply = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="[1]"))])
        with mock.patch("agent.auxiliary_client.call_llm", return_value=reply):
            told = self.look(spec)
        self.assertIn("1 new", told)
        self.assertEqual(self.held()["calls"][0]["reason"], "condition")
        events.finish(completed=True)
        self.mail("m3")
        with mock.patch("agent.auxiliary_client.call_llm", side_effect=RuntimeError("down")):
            self.assertIn("m3", self.look(spec))

    def test_an_app_that_cannot_be_read_wakes_nobody_and_is_counted(self):
        self.answer = RuntimeError("no")
        self.answer.sign_in = True
        self.assertIsNone(self.look(MAIL))
        self.assertIsNone(self.look(MAIL))
        trouble = self.held()["trouble"]
        self.assertEqual((trouble["cause"], trouble["times"]), ("signIn", 2))
        self.mail("m1")
        self.assertIn("m1", self.look(MAIL))
        self.assertNotIn("trouble", self.held())

    def test_the_preview_counts_the_last_week_and_keeps_nothing(self):
        self.mail("m1", "m2")
        found = events.preview(MAIL, time.time())
        self.assertEqual((found["count"], found["more"]), (2, False))
        self.assertIn("About m1", found["titles"])
        self.assertEqual(list((self.home / "scripts").iterdir()), [])


if __name__ == "__main__":
    unittest.main()
