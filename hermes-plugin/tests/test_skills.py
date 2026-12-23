"""The plugin's one skill reaches Hermes's skill index whole, and every text that sends a Bot to one
of its references names a file that is there.

Novogent widens a Bot's index lines to 200 characters (`SKILL_INDEX_WIDTH` in packages/hermes), and
Hermes holds its own skills to the front matter its authoring standard lists
(`tests/skills/test_authoring_standards.py`); Novogent's skill meets the same rules.
"""

import re
import unittest

from registrations import PLUGIN_DIR, module, registrations

INDEX_LINE_MAX = 200
GUIDE = PLUGIN_DIR / "skills" / "guide"
FIELDS = ("name", "description", "version", "author", "license", "platforms")


class PluginSkillsTest(unittest.TestCase):
    def test_the_guide_is_the_one_skill_and_meets_hermes_skill_format(self):
        skills = registrations().skills
        self.assertEqual(set(skills), {"guide"})
        path, description, front = skills["guide"]
        self.assertEqual(path, GUIDE / "SKILL.md")
        self.assertEqual([field for field in FIELDS if field not in front], [])
        self.assertEqual(front["name"], "guide")
        self.assertTrue(front["metadata"]["hermes"]["tags"])
        self.assertEqual(description, front["description"])
        self.assertLessEqual(len(description), INDEX_LINE_MAX)
        self.assertTrue(description.endswith("."))

    def test_every_reference_a_text_names_is_there_and_the_guide_lists_each(self):
        # A Bot reads a reference or a widget with skill_view by the path the text gives; a renamed
        # file would leave it nothing to read, and one the guide does not list is never read.
        texts = {
            str(path.relative_to(GUIDE)): path.read_text(encoding="utf-8")
            for path in GUIDE.rglob("*.md")
        }
        texts["the chat note"] = module("chat").TEXT
        named = {
            name: set(re.findall(r"(?:references/[\w-]+\.md|assets/widgets/[\w-]+\.html)", text))
            for name, text in texts.items()
        }
        for name, references in named.items():
            for reference in sorted(references):
                with self.subTest(text=name, reference=reference):
                    self.assertTrue((GUIDE / reference).is_file())
        files = {f"references/{path.name}" for path in (GUIDE / "references").iterdir()}
        self.assertEqual(named["SKILL.md"], files)
        widgets = {f"assets/widgets/{path.name}" for path in (GUIDE / "assets/widgets").iterdir()}
        self.assertEqual(named["references/live-pages.md"] & widgets, widgets)

    def test_the_guides_honcho_runs_the_image_novogent_runs(self):
        image = re.compile(r"image: (\S+/honcho@\S+|pgvector/\S+)")
        own = (GUIDE.parents[2] / "deploy/honcho/compose.yaml").read_text(encoding="utf-8")
        remote = (GUIDE / "assets/honcho/compose.yaml").read_text(encoding="utf-8")
        self.assertEqual(image.findall(remote), image.findall(own))


if __name__ == "__main__":
    unittest.main()
