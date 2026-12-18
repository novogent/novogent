"""The patterns a person's `always` approval kept, as the plugin reports them to the server."""

import importlib
import sys
import types
import unittest
from pathlib import Path
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load_approvals():
    package = types.ModuleType("novogent_plugin")
    package.__path__ = [str(PLUGIN_DIR)]
    sys.modules.setdefault("novogent_plugin", package)
    return importlib.import_module("novogent_plugin.approvals")


approvals = load_approvals()


class PatternsTest(unittest.TestCase):
    def test_the_list_wins_over_the_single_key_and_repeats_and_blanks_are_dropped(self):
        self.assertEqual(
            approvals.patterns_of("rm -rf", ["rm -rf", "", "git push --force", "rm -rf", 7]),
            ["rm -rf", "git push --force"],
        )
        self.assertEqual(approvals.patterns_of("curl | sh", None), ["curl | sh"])
        self.assertEqual(approvals.patterns_of(None, None), [])


class RecordTest(unittest.TestCase):
    def test_only_an_always_answer_with_patterns_is_sent(self):
        sent = []

        class Now:
            def __init__(self, target, args, **_kwargs):
                self.target, self.args = target, args

            def start(self):
                sent.append(self.args)

        with (
            mock.patch.object(approvals.threading, "Thread", Now),
            mock.patch("novogent_plugin.company._profile", return_value="ada"),
        ):
            approvals.record(choice="once", pattern_key="rm -rf")
            approvals.record(choice="always", pattern_keys=[])
            approvals.record(choice="always", pattern_key="rm -rf", command="rm -rf build")
        self.assertEqual(sent, [("ada", ["rm -rf"])])


if __name__ == "__main__":
    unittest.main()
