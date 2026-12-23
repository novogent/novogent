"""File snapshots of a chat's whole working folder, so a chat's undo covers every file a Bot changes.

Hermes snapshots the folder of each file a tool writes: the nearest folder it already snapshots,
else the nearest project root (a `.git`, a `package.json` and the like), else the file's own folder.
A chat lists and restores only its working folder's snapshots (`rollback.*`), and the company's
working folder has no project marker, so a Bot's file in `bots/<Bot ID>/` would be snapshotted on
its own and never offered for undo. One snapshot of the working folder, taken before the first file
change, makes it the folder Hermes snapshots for every file below it.
"""

import logging

logger = logging.getLogger(__name__)

# The tools Hermes snapshots a file's folder for (agent/tool_executor.py).
FILE_TOOLS = frozenset({"write_file", "patch"})
REASON = "before the first file change in this folder"

# Another Bot's file that goes away while git reads the folder fails its snapshot, so a later write
# tries again. A folder Hermes will not snapshot, such as a huge one, stops costing git calls.
TRIES = 3

# (Hermes home, folder) pairs already snapshotted, so later writes cost no git call.
_owned: set[tuple[str, str]] = set()
_failed: dict[tuple[str, str], int] = {}


def own_folder(manager, home: str, folder: str) -> bool:
    """Snapshots `folder` once when its store has no snapshot of it; True when this call took one."""
    key = (home, folder)
    if key in _owned:
        return False
    if manager.list_checkpoints(folder):
        _owned.add(key)
        return False
    if manager.ensure_checkpoint(folder, REASON):
        _owned.add(key)
        return True
    _failed[key] = _failed.get(key, 0) + 1
    if _failed[key] >= TRIES:
        _owned.add(key)
    return False


def working_folder(task_id: str) -> str | None:
    """The folder a task's relative paths resolve against, as Hermes's file tools find it: the
    session's own folder first. None for a container, and when Hermes knows no folder (its file
    tools would then use the process's, which is no chat's)."""
    from terminal_backends.workspace_paths import (
        _authoritative_workspace_root,
        container_backend_for_task,
    )

    if container_backend_for_task(task_id) is not None:
        return None
    return _authoritative_workspace_root(task_id)


def hold_working_folder(tool_name: str = "", task_id: str = "", **_kwargs):
    """Hermes's `pre_tool_call`: runs before Hermes snapshots a file's folder, and never blocks."""
    if tool_name not in FILE_TOOLS:
        return None
    try:
        from agent.checkpoints.manager import CheckpointManager
        from hermes_cli.config import load_config
        from hermes_constants import get_hermes_home
        from tui_gateway.checkpoints import resolve_checkpoints_enabled

        if not resolve_checkpoints_enabled(load_config()):
            return None
        folder = working_folder(task_id or "default")
        if folder:
            own_folder(CheckpointManager(enabled=True), str(get_hermes_home()), folder)
    except Exception as error:  # a missed snapshot leaves Hermes's own, never the Bot's write
        logger.debug("working folder snapshot skipped: %s", error)
    return None
