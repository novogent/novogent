"""The working folder snapshot: with it, Hermes snapshots a Bot's file below the folder as the folder."""

import importlib
import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

PLUGIN_DIR = Path(__file__).resolve().parent.parent


def load(name):
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", PLUGIN_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


snapshots = load("snapshots")


def hermes(name):
    """Hermes's own module, with the plugin folder (whose `bots.py` shadows Hermes's `bots`) out of
    the path while it loads."""
    shadowing = [entry for entry in sys.path if Path(entry or ".").resolve() == PLUGIN_DIR]
    for entry in shadowing:
        sys.path.remove(entry)
    if not hasattr(sys.modules.get("bots"), "__path__"):
        sys.modules.pop("bots", None)
    try:
        return importlib.import_module(name)
    finally:
        sys.path[:0] = shadowing


class SnapshotsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        base = Path(self.temp.name).resolve()
        self.home_was = os.environ.get("HERMES_HOME")
        os.environ["HERMES_HOME"] = str(base / "hermes")
        (base / "hermes").mkdir()
        self.folder = base / "workspace"
        self.bot_folder = self.folder / "bots" / ("b~" + "a" * 32)
        self.bot_folder.mkdir(parents=True)
        (self.bot_folder / "report.md").write_text("# Report\n", encoding="utf-8")
        snapshots._owned.clear()
        snapshots._failed.clear()
        self.manager = hermes("agent.checkpoints.manager").CheckpointManager(enabled=True)

    def tearDown(self):
        if self.home_was is None:
            os.environ.pop("HERMES_HOME", None)
        else:
            os.environ["HERMES_HOME"] = self.home_was
        self.temp.cleanup()

    def test_a_file_below_the_folder_is_snapshotted_as_the_folder_once_it_holds_one(self):
        report = str(self.bot_folder / "report.md")
        self.assertEqual(self.manager.get_working_dir_for_path(report), str(self.bot_folder))

        self.assertTrue(snapshots.own_folder(self.manager, "home", str(self.folder)))
        self.assertEqual(self.manager.get_working_dir_for_path(report), str(self.folder))
        listed = self.manager.list_checkpoints(str(self.folder))
        self.assertEqual([each["reason"] for each in listed], [snapshots.REASON])

    def test_a_folder_with_snapshots_is_left_as_it_is(self):
        self.manager.ensure_checkpoint(str(self.folder), "before write_file")
        self.assertFalse(snapshots.own_folder(self.manager, "home", str(self.folder)))
        self.assertFalse(snapshots.own_folder(self.manager, "home", str(self.folder)))
        listed = self.manager.list_checkpoints(str(self.folder))
        self.assertEqual([each["reason"] for each in listed], ["before write_file"])

    def test_a_failed_snapshot_is_tried_again_at_later_writes_and_then_given_up(self):
        folder = str(self.folder)
        with mock.patch.object(self.manager, "ensure_checkpoint", return_value=False) as failing:
            for _ in range(snapshots.TRIES + 1):
                self.assertFalse(snapshots.own_folder(self.manager, "gone", folder))
            self.assertEqual(failing.call_count, snapshots.TRIES)
            self.assertFalse(snapshots.own_folder(self.manager, "home", folder))
        self.assertTrue(snapshots.own_folder(self.manager, "home", folder))

    def test_the_working_folder_is_the_one_the_task_s_paths_resolve_against(self):
        terminal = hermes("tools.terminal_tool")
        hermes("terminal_backends.workspace_paths")
        was = os.environ.pop("TERMINAL_CWD", None)
        terminal.register_task_env_overrides("snapshots-task", {"cwd": str(self.folder)})
        try:
            self.assertEqual(snapshots.working_folder("snapshots-task"), str(self.folder))
            self.assertIsNone(snapshots.working_folder("no-such-task"))
        finally:
            terminal.clear_task_env_overrides("snapshots-task")
            if was is not None:
                os.environ["TERMINAL_CWD"] = was

    def test_only_file_changes_reach_the_folder_and_the_hook_never_blocks(self):
        self.assertIsNone(snapshots.hold_working_folder("read_file", args={"path": "a.md"}))
        self.assertIsNone(snapshots.hold_working_folder("write_file", args={"path": "a.md"}))


if __name__ == "__main__":
    unittest.main()
