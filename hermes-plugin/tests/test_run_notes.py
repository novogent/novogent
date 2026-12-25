"""What a routine's run is told about itself, from the identity Hermes gives a run."""

import unittest
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest import mock

from registrations import module, registrations

run_notes = module("run_notes")
NOW = datetime(2026, 11, 27, 15, 0, tzinfo=UTC)


def execution(late: timedelta | None):
    due = None if late is None else (NOW - late).isoformat()
    return SimpleNamespace(job_id="job1", scheduled_instant=due, started_at=NOW.isoformat())


class RunNotesTest(unittest.TestCase):
    def told(self, run, refs=None) -> str:
        with (
            mock.patch("cron.execution_identity.current_cron_execution", return_value=run),
            mock.patch("cron.jobs.get_job", return_value={"context_from": refs}),
        ):
            answer = run_notes.tell(conversation_history=[], turn_id="turn")
        return answer["context"] if answer else ""

    def test_only_a_run_that_knows_its_last_report_hears_how_to_read_it(self):
        on_time = execution(timedelta(0))
        told = self.told(on_time, ["self"])
        self.assertIn("the last run failed", told)
        self.assertIn("as a reminder does, give them in full", told)
        self.assertEqual(self.told(on_time, ["other"]), "")

    def test_a_late_run_hears_when_it_was_due(self):
        with mock.patch("hermes_time.now", return_value=NOW):
            text = self.told(execution(timedelta(hours=6)))
        self.assertIn("due at 2026-11-27 09:00 (UTC+0000)", text)
        self.assertIn("started at 2026-11-27 15:00", text)
        self.assertIn(run_notes.tell, registrations().hooks["pre_llm_call"])

    def test_a_run_on_time_by_hand_or_outside_a_routine_hears_nothing(self):
        for run in (execution(timedelta(minutes=2)), execution(None), None):
            self.assertEqual(self.told(run), "")
