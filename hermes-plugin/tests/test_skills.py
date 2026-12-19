"""The plugin's skills reach Hermes's skill index whole, and the chat section names them.

Hermes clips each index line to 60 characters (`agent/skill_utils.py`, `SKILL_PROMPT_DESC_LIMIT`)
and holds its own skills to the front matter its authoring standard lists
(`tests/skills/test_authoring_standards.py`); Novogent's skills meet the same rules.
"""

import re
import unittest

from registrations import PLUGIN_DIR, registrations
from test_chat import chat

INDEX_LINE_MAX = 60
FIELDS = ("name", "description", "version", "author", "license", "platforms")


class PluginSkillsTest(unittest.TestCase):
    def test_each_skill_meets_hermes_skill_format(self):
        skills = registrations().skills
        self.assertEqual(set(skills), {"chat-output", "extend", "handbook", "setup"})
        for name, (path, description, front) in skills.items():
            with self.subTest(skill=name):
                self.assertEqual(path, PLUGIN_DIR / "skills" / name / "SKILL.md")
                self.assertEqual([field for field in FIELDS if field not in front], [])
                self.assertEqual(front["name"], name)
                self.assertTrue(front["metadata"]["hermes"]["tags"])
                self.assertEqual(description, front["description"])
                self.assertLessEqual(len(description), INDEX_LINE_MAX)
                self.assertTrue(description.endswith("."))

    def test_every_reference_a_skill_names_is_there(self):
        # A Bot reads a reference or a widget with skill_view by the path the text gives; a renamed
        # file would leave it nothing to read.
        skills = PLUGIN_DIR / "skills"
        named = {
            (path, match.group(1))
            for path in skills.rglob("*.md")
            for match in re.finditer(
                r"`(references/[\w-]+\.md|assets/widgets/[\w-]+\.html)`",
                path.read_text(encoding="utf-8"),
            )
        }
        kinds = {reference.split("/")[0] for _, reference in named}
        self.assertEqual(kinds, {"references", "assets"}, "setup names files, chat-output widgets")
        for path, reference in sorted(named):
            with self.subTest(text=str(path.relative_to(skills)), reference=reference):
                self.assertTrue(any((skill / reference).is_file() for skill in skills.iterdir()))

    def test_the_chat_section_points_to_the_skills(self):
        text = chat.section({"platform": "local"})
        self.assertIn("novogent:chat-output", text)
        self.assertIn("novogent:handbook", text)


if __name__ == "__main__":
    unittest.main()
