"""Every system prompt section fits beside the others, at its longest.

Hermes puts a note that names a file in place of a section over its own cap or over what all plugins
share. Hermes's own functions count here, so a change in its framing or its limits fails this test
instead of taking a Bot's policy out of its prompt.
"""

import unittest

from hermes_cli.plugins_dispatch import (
    RenderedPluginSystemPromptSection,
    format_system_prompt_sections,
    system_prompt_sections_limit,
)
from registrations import module, registrations

style = module("style")


class PromptBudgetTest(unittest.TestCase):
    def test_all_sections_fit_at_their_longest(self):
        sections = registrations().sections
        self.assertEqual(
            list(sections), ["novogent.answer-style", "novogent.conduct", "novogent.operating-policy"]
        )
        full = [
            RenderedPluginSystemPromptSection(
                id=name, content="x" * limit, position="after_memory", plugin="novogent"
            )
            for name, (_provider, limit) in sections.items()
        ]
        # The limit follows the model's window; a window this small gets the least Hermes ever gives.
        self.assertLessEqual(len(format_system_prompt_sections(full)), system_prompt_sections_limit(1))

    def test_the_longest_way_of_answering_fits_its_section(self):
        for length in (None, *style.LENGTHS):
            with self.subTest(length=length):
                text = style.render(
                    {
                        "tone": max(style.TONES, key=lambda name: len(style.TONES[name])),
                        "length": length,
                        "rules": "x" * style.RULES_MAX_CHARS,
                    }
                )
                self.assertLessEqual(len(text), style.MAX_CHARS)


if __name__ == "__main__":
    unittest.main()
