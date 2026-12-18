"""Every tool the plugin registers reads whole in Hermes's tool search catalog.

Hermes defers plugin tools behind its tool search by default and lists each one by the first sentence
of its description, clipped at 80 characters (`tools/tool_search_catalog.py`, `_short_desc`). A Bot
picks a company tool from that line alone, so the line must say what the tool does without a clip.
"""

import re
import unittest

from registrations import registrations

# Hermes's sentence end and catalog cap, as `_SENTENCE_END_RE` and `CATALOG_SUMMARY_MAX_CHARS` hold them.
SENTENCE_END = re.compile(r"(?<!\be\.g)(?<!\bi\.e)(?<!\betc)[.!?](?=\s|$)")
CATALOG_LINE_MAX = 80


def first_sentence(description: str) -> str:
    text = " ".join(description.split())
    end = SENTENCE_END.search(text)
    return text[: end.end()] if end else text


class CatalogLinesTest(unittest.TestCase):
    def test_every_tool_has_a_whole_catalog_line(self):
        tools = registrations().tools
        self.assertIn("escalate", tools)
        for name, schema in tools.items():
            line = first_sentence(schema["description"])
            with self.subTest(tool=name):
                self.assertLessEqual(len(line), CATALOG_LINE_MAX, line)


if __name__ == "__main__":
    unittest.main()
