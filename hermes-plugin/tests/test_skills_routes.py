"""A skill with its files, written through the route into a Hermes home in a temporary folder."""

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

PLUGIN_DIR = Path(__file__).resolve().parent.parent
PREFIX = "/api/plugins/novogent"
SKILL = "---\nname: overdue-invoices\ndescription: Lists unpaid invoices and words the reminders.\n---\n\n{}\n"


def load_skills():
    spec = importlib.util.spec_from_file_location(
        "novogent_plugin_skills", PLUGIN_DIR / "dashboard" / "skills_routes.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class SkillsRoutesTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.home = Path(self.temp.name).resolve() / "hermes"
        (self.home / "skills").mkdir(parents=True)
        self.home_was = os.environ.get("HERMES_HOME")
        os.environ["HERMES_HOME"] = str(self.home)
        app = FastAPI()
        app.include_router(load_skills().router, prefix=PREFIX)
        self.client = TestClient(app)
        self.skill = self.home / "skills" / "overdue-invoices"

    def tearDown(self):
        if self.home_was is None:
            os.environ.pop("HERMES_HOME", None)
        else:
            os.environ["HERMES_HOME"] = self.home_was
        self.temp.cleanup()

    def write(self, **body):
        return self.client.post(f"{PREFIX}/skills/write", json={"name": "overdue-invoices", **body})

    def test_a_new_skill_arrives_with_its_files_and_changes_them_later(self):
        answer = self.write(
            content=SKILL.format("Run scripts/overdue.py, then word each reminder as references/tone.md says."),
            create=True,
            write=[
                {"path": "scripts/overdue.py", "content": "print('INV-1 120.00')\n"},
                {"path": "references/tone.md", "content": "Short and friendly.\n"},
            ],
        )
        self.assertEqual(answer.status_code, 200, answer.text)
        self.assertEqual((self.skill / "scripts" / "overdue.py").read_text(), "print('INV-1 120.00')\n")
        self.assertEqual((self.skill / "references" / "tone.md").read_text(), "Short and friendly.\n")

        answer = self.write(
            content=SKILL.format("Run scripts/overdue.py and send one reminder each."),
            remove=["references/tone.md"],
        )
        self.assertEqual(answer.status_code, 200, answer.text)
        self.assertIn("send one reminder each", (self.skill / "SKILL.md").read_text())
        self.assertFalse((self.skill / "references" / "tone.md").exists())
        self.assertTrue((self.skill / "scripts" / "overdue.py").exists())

    def test_a_file_hermes_refuses_leaves_no_part_of_the_skill(self):
        answer = self.write(
            content=SKILL.format("Run the script."),
            create=True,
            write=[
                {"path": "scripts/overdue.py", "content": "print('INV-1')\n"},
                {"path": "notes/outside.md", "content": "Not a folder a skill keeps files in.\n"},
            ],
        )
        self.assertEqual(answer.status_code, 400)
        self.assertIn("notes/outside.md", answer.json()["detail"])
        self.assertFalse(self.skill.exists())

    def test_a_write_with_nothing_in_it_is_refused(self):
        self.assertEqual(self.write().status_code, 400)
        self.assertEqual(self.write(create=True, write=[{"path": "scripts/a.py", "content": "1"}]).status_code, 400)


if __name__ == "__main__":
    unittest.main()
