"""A Bot's way of answering, from what its page saved to what its prompt says."""

import re
import unittest

from registrations import PLUGIN_DIR, module

style = module("style")
SCHEMA = PLUGIN_DIR.parent / "packages" / "api" / "src" / "schemas" / "bots.ts"


class StyleTest(unittest.TestCase):
    def test_a_tone_a_length_and_the_persons_rules_hold_together(self):
        text = style.render({"tone": "playful", "length": "short", "rules": "No tables."})
        self.assertIn(style.TONES["playful"], text)
        self.assertIn(style.LENGTHS["short"], text)
        self.assertTrue(text.endswith(f"{style.RULES_HEAD}\n\nNo tables."))

    def test_an_unset_or_unknown_style_stays_brief_in_the_persons_language(self):
        for stored in (
            None, {}, {"tone": "", "length": "", "rules": " "}, {"tone": "gone", "length": "gone"}, "odd"
        ):
            text = style.render(stored)
            self.assertIn(style.LANGUAGE, text)
            self.assertIn(style.DEFAULT_LENGTH, text)
            self.assertNotIn(style.RULES_HEAD, text)
            self.assertFalse(any(tone in text for tone in style.TONES.values()))

    def test_an_explicit_length_replaces_the_default_without_losing_the_persons_rules(self):
        text = style.render({"length": "detailed", "rules": "Use examples."})
        self.assertIn(style.LENGTHS["detailed"], text)
        self.assertNotIn(style.DEFAULT_LENGTH, text)
        self.assertTrue(text.endswith("Use examples."))

    def test_the_names_and_the_limit_are_the_ones_the_api_takes(self):
        schema = SCHEMA.read_text(encoding="utf-8")

        def names(constant):
            listed = re.search(rf"{constant} = \[([^\]]*)\]", schema).group(1)
            return re.findall(r'"(\w+)"', listed)

        self.assertEqual(names("ANSWER_TONES"), list(style.TONES))
        self.assertEqual(names("ANSWER_LENGTHS"), list(style.LENGTHS))
        limit = re.search(r"ANSWER_RULES_MAX = (\d+)", schema).group(1)
        self.assertEqual(int(limit), style.RULES_MAX_CHARS)


if __name__ == "__main__":
    unittest.main()
