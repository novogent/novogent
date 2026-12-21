"""Every system prompt section fits beside the others, at its longest.

Hermes takes a section only up to its own cap and leaves out, with a log line nobody reads, the one
that passes what all plugins share. Hermes's own functions count here, so a change in its framing or
its limits fails this test instead of dropping a Bot's policy.
"""

import unittest

from hermes_cli.plugins_dispatch import (
    MAX_SYSTEM_PROMPT_SECTIONS_TOTAL_CHARS,
    RenderedPluginSystemPromptSection,
    format_system_prompt_sections,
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
        self.assertLessEqual(len(format_system_prompt_sections(full)), MAX_SYSTEM_PROMPT_SECTIONS_TOTAL_CHARS)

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
