"""How a call stands, how it is left, what its words become, and the calls a calendar holds."""

import contextlib
import importlib.util
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

ROUTES = Path(__file__).resolve().parent.parent / "dashboard" / "meeting_routes.py"
MEETING = "meeting-0001"
USAGE = {"input_tokens": 10, "output_tokens": 5, "cache_read_tokens": 0, "reasoning_tokens": 0, "cost_usd": 0.01}


async def in_scope(_profile, work):
    return work()


class MeetingRoutesTest(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location("novogent_plugin_meetings_test", ROUTES)
        self.routes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.routes)
        app = FastAPI()
        app.include_router(self.routes.router)
        self.client = TestClient(app)
        place = tempfile.TemporaryDirectory()
        self.addCleanup(place.cleanup)
        self.root = Path(place.name)
        for target, stand_in in (
            ("hermes_cli.web_routers._common.config_scoped_to_thread", in_scope),
            ("hermes_cli.web_routers._common._config_profile_scope", lambda *_, **__: contextlib.nullcontext()),
        ):
            patch = mock.patch(target, stand_in)
            patch.start()
            self.addCleanup(patch.stop)
        patch = mock.patch.object(self.routes.meetings, "root", lambda: self.root)
        patch.start()
        self.addCleanup(patch.stop)

    def post(self, name, **body):
        return self.client.post(f"/meetings/{name}", json={"profile": "ada", **body}).json()

    def call(self, born=1, **status):
        folder = self.root / MEETING
        folder.mkdir(exist_ok=True)
        run = {"pid": os.getpid(), "born": born}
        (folder / "run.json").write_text(json.dumps(run), encoding="utf-8")
        (folder / "status.json").write_text(json.dumps(status), encoding="utf-8")
        return folder

    def test_a_call_is_told_as_it_stands(self):
        self.assertEqual(self.post("state", meeting=MEETING), {"state": "gone"})
        with mock.patch("gateway.status.get_process_start_time", lambda _pid: 1):
            folder = self.call(lobbyWaiting=True)
            self.assertEqual(self.post("state", meeting=MEETING)["state"], "waiting")
            self.call(joinedAt=5)
            self.assertEqual(self.post("state", meeting=MEETING)["state"], "joined")
            (folder / "notice.json").write_text('{"at": 7}', encoding="utf-8")
            told = self.post("state", meeting=MEETING)
            self.assertEqual((told["state"], told["noticeAt"]), ("noting", 7))
            self.call(joinedAt=5, exited=True, leaveReason="no_notice")
            self.assertEqual(self.post("state", meeting=MEETING)["reason"], "notice")
            # The process is gone without a word of why.
            self.call(born=2, joinedAt=5)
            self.assertEqual(self.post("state", meeting=MEETING)["reason"], "failed")

    def test_leaving_before_the_process_began_keeps_it_out(self):
        left = self.post("leave", meeting=MEETING)
        self.assertEqual((left["state"], left["reason"]), ("ended", "left"))
        self.assertTrue((self.root / MEETING / "run.json").exists())
        self.assertTrue(self.post("forget", meeting=MEETING)["forgotten"])
        # The mark outlives that, because the process may come later still.
        self.assertFalse(self.routes.meetings.begin(self.root / MEETING, {"pid": 1}))
        self.assertEqual(self.client.post(
            "/meetings/state", json={"profile": "ada", "meeting": "../../etc"}).status_code, 422)

    def test_words_are_deleted_once_fetched_or_after_thirty_days(self):
        with mock.patch("gateway.status.get_process_start_time", lambda _pid: 1):
            folder = self.call(joinedAt=5)
            (folder / "words.jsonl").write_text("{}", encoding="utf-8")
            running = self.client.post("/meetings/forget", json={"profile": "ada", "meeting": MEETING})
            self.assertEqual((running.status_code, folder.exists()), (409, True))
            self.call(joinedAt=5, exited=True)
            # The process lives on for a moment after the call said it ended.
            alive = iter([True, True])
            with mock.patch.object(self.routes, "_is_ours", lambda _run: next(alive, False)), \
                    mock.patch.object(self.routes.os, "kill") as kill:
                self.assertTrue(self.post("forget", meeting=MEETING)["forgotten"])
            self.assertEqual((kill.call_count, folder.exists()), (1, False))
        folder = self.call(born=2)
        self.post("sweep")
        self.assertTrue(folder.exists())
        old = time.time() - self.routes.FORGOTTEN_S - 60
        os.utime(folder, (old, old))
        self.post("sweep")
        self.assertFalse(folder.exists())

    def test_words_come_in_parts(self):
        folder = self.call()
        lines = [{"n": n, "who": "Ada", "said": "a" * 60, "at": n} for n in range(5)]
        (folder / "words.jsonl").write_text("\n".join(json.dumps(line) for line in lines), encoding="utf-8")
        with mock.patch.object(self.routes, "PART_CHARS", 130):
            first = self.post("words", meeting=MEETING)
            self.assertEqual((len(first["words"]), first["next"]), (2, 2))
            last = self.post("words", meeting=MEETING, after=4)
            self.assertEqual((len(last["words"]), last["next"]), (1, None))

    def write(self, *answers) -> tuple[dict, list]:
        left, requests = list(answers), []

        def complete(_provider, _model, request, timeout=0):
            requests.append(request)
            message = {"content": left.pop(0)}
            return {"completion": {"model": "m", "choices": [{"message": message}]}, "usage": USAGE}

        words = [{"who": "Ada", "said": "I will send the offer on Monday."},
                 {"who": "Bora", "said": "Then I will call the printer."}]
        with mock.patch.object(self.routes.app_model, "_own_model", lambda: ("nous", "m")), \
                mock.patch.object(self.routes.app_model.calls, "complete", complete):
            self.assertTrue(self.post("write", job="job-0001", language="English", words=words)["started"])
            for _ in range(200):
                written = self.post("written", job="job-0001")
                if written["state"] != "writing":
                    return written, requests
                time.sleep(0.01)
        self.fail("the notes did not come")

    def test_two_spoken_tasks_become_two_tasks_with_names(self):
        answer = {"title": "Offer", "summary": "The offer goes out.", "decisions": [], "tasks": [
            {"text": "Send the offer", "who": "Ada", "when": "Monday"},
            {"text": "Call the printer", "who": "Bora", "when": ""}, {"text": "", "who": "Ada", "when": ""}]}
        written, requests = self.write(json.dumps(answer))
        self.assertEqual([(task["text"], task["who"]) for task in written["notes"]["tasks"]],
                         [("Send the offer", "Ada"), ("Call the printer", "Bora")])
        self.assertNotIn("tools", requests[0])
        self.assertEqual(len(written["used"]), 1)

    def test_a_long_call_is_read_in_parts_and_a_wrong_answer_still_counts(self):
        with mock.patch.object(self.routes, "READ_CHARS", 45):
            written, requests = self.write(json.dumps({"title": "First", "summary": "Part one."}), "no notes")
        self.assertEqual((written["state"], written["reason"], len(written["used"])), ("failed", "model", 2))
        self.assertIn("Part one.", requests[1]["messages"][1]["content"])

    def test_a_calendar_gives_the_calls_with_a_meet_link(self):
        now = time.time()

        def at(hours):
            return {"dateTime": self.routes.events._stamp(now + hours * 3600)}

        rows = [{"id": "1", "summary": "Weekly", "hangoutLink": "https://meet.google.com/abc-defg-hij",
                 "start": at(1), "end": at(2)},
                {"id": "2", "summary": "Lunch", "start": at(3), "end": at(4)},
                {"id": "3", "summary": "Over", "hangoutLink": "https://meet.google.com/abc-defg-hik",
                 "start": at(-1), "end": at(-0.5)}]
        with mock.patch("tools.connectors.read.read_connector", lambda *_, **__: {"data": {"items": rows}}):
            found = self.post("upcoming")
            other = self.post("upcoming", alias="work")
        self.assertEqual([row["title"] for row in found["meetings"]], ["Weekly"])
        # Another account answered than the one asked for.
        self.assertEqual(other, {"read": False, "meetings": []})


if __name__ == "__main__":
    unittest.main()
