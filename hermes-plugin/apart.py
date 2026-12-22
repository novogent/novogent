"""Keeps the people who work with one Bot apart, where Hermes itself has no notion of a person.

`session_search` reads every session of the profile and the `memory` tool writes notes every session
starts with. The Novogent server marks a Bot that several people work with (`packages/hermes/src/apart.ts`);
from then on neither runs, and the Bot changes a skill, which everyone's sessions load, only for
someone who may manage it. A conversation from a messaging app is held to the same without the mark:
whoever writes there has no account, so they are never known to be the one person of a Bot.

The company's skills lie in the working folder, where Hermes's file tools reach them too. Those tools
change no skill that needs asking for: `skill_manage` is the one that asks, scans and can be undone.
"""

import os
from pathlib import Path

from . import arguments, company, turns

KEY = "kept_apart"
HIDDEN = {
    "session_search": (
        "Several people work with you, and other sessions may be another person's, so they cannot be "
        "searched. Use this conversation, memory_search and the board."
    ),
    "memory": (
        "Several people work with you, so notes every conversation would read are off. Save what this "
        "person will need again with keep_notes."
    ),
}
FROM_AN_APP = {
    "session_search": (
        "This conversation came through a messaging app and your other sessions are other people's, so "
        "they cannot be searched here. Use this conversation."
    ),
    "memory": (
        "This conversation came through a messaging app, so nothing from it goes into notes your other "
        "conversations read. Carry on without saving."
    ),
}
TEACHES = "skill_manage"
UNCHECKED = "Novogent could not check who may change this skill, so nothing was changed. Carry on without it."
FILES = frozenset({"write_file", "patch"})
WITH_SKILL_MANAGE = (
    "Others read the skills in this folder too, so a file tool changes nothing in it and nothing was "
    "changed. Use skill_manage, which also writes a skill's files. If it refuses, carry on without the change."
)

# What Hermes calls a session that no messaging app brought, beside its own list of them.
OTHER_SURFACES = frozenset({"gui", "bot_room", "a2a", "cron", "subagent", "acp", "oneshot"})


def from_an_app() -> bool:
    """Whether a messaging app brought this conversation; a surface nobody named here counts as one."""
    if turns.current_run():
        return False
    try:
        from gateway.session_context import NON_MESSAGING_SESSION_SURFACES, get_session_env
    except ImportError:
        return True
    names = (
        os.getenv("HERMES_PLATFORM") or get_session_env("HERMES_SESSION_PLATFORM", ""),
        get_session_env("HERMES_SESSION_SOURCE", ""),
    )
    return any(
        str(name or "").strip().lower() not in NON_MESSAGING_SESSION_SURFACES | OTHER_SURFACES
        for name in names
    )


def kept(get_config) -> bool:
    """Whether several people work with the Bot; a mark that cannot be read counts as one that is there."""
    try:
        return bool(get_config(KEY))
    except Exception:
        return True


def _for_every_bot(args: dict) -> bool:
    """Whether the call writes a skill outside this Bot's own folder, where other Bots read it too."""
    from agent.skill_utils import get_skill_create_dir
    from tools.skill_manager_tool import _find_skill, _skills_dir

    own = _skills_dir().resolve()
    operations = args.get("operations")
    for each in [args] if operations is None else operations:
        found = _find_skill(str(each.get("name") or args.get("name") or ""))
        folder = found["path"] if found else get_skill_create_dir() or own
        if not folder.resolve().is_relative_to(own):
            return True
    return False


def _named_files(args: dict) -> list[str]:
    """Every file a `write_file` or `patch` call names; a patch may name several, and new places."""
    from tools.builtin.files.v4a import parse_v4a_patch

    named = [args.get("path")]
    if isinstance(args.get("patch"), str):
        # A patch Hermes cannot parse changes nothing.
        operations, _error = parse_v4a_patch(args["patch"])
        named += [path for each in operations for path in (each.file_path, each.new_path)]
    return [path for path in named if isinstance(path, str) and path]


def _on_this_computer(path, task_id: str) -> Path | None:
    """Where a path Hermes resolved lies on this computer; None for one only a container has."""
    from terminal_backends.workspace_paths import container_backend_for_task

    if container_backend_for_task(task_id) is None:
        return Path(path)
    from tools.terminal_tool import _get_env_config, _resolve_task_host_cwd

    folder = _resolve_task_host_cwd(_get_env_config(), task_id)
    if not folder or not path.is_relative_to("/workspace"):
        return None
    return Path(folder, path.relative_to("/workspace")).resolve()


def _same(one: Path, other: Path) -> bool:
    """By the disk's own answer, because some disks open a folder by any letter case."""
    try:
        return one.samefile(other)
    except OSError:
        return one == other


def _skills_written(args: dict, task_id: str) -> str | None:
    """Whose skills a file tool's call would change: the `company`'s, the Bot's `own`, or none."""
    from agent.skill_utils import get_all_skills_dirs
    from hermes_constants import get_skills_dir
    from terminal_backends.workspace_paths import _resolve_path_for_task

    own = get_skills_dir()
    shared = [folder for folder in get_all_skills_dirs() if not _same(folder, own)]
    found = None
    for name in _named_files(args):
        # A delete or a move acts on a link itself, a write on the file it leads to.
        entry = _resolve_path_for_task(os.path.dirname(name) or ".", task_id) / os.path.basename(name)
        for path in (entry, _resolve_path_for_task(name, task_id)):
            place = _on_this_computer(path, task_id)
            for folder in (place, *place.parents) if place else ():
                if any(_same(folder, each) for each in shared):
                    return "company"
                if _same(folder, own):
                    found = "own"
                    break
    return found


def gate(get_config):
    """Hermes's `pre_tool_call` for what would carry one person's words to another."""

    def check(tool_name="", args=None, session_id="", turn_id="", task_id="", **_kwargs):
        if tool_name in FILES:
            try:
                whose = _skills_written(arguments.as_run(tool_name, args), task_id or "default")
                refused = whose == "company" or (whose == "own" and (from_an_app() or kept(get_config)))
            except Exception:
                refused = True
            return {"action": "block", "message": WITH_SKILL_MANAGE} if refused else None
        if tool_name != TEACHES and tool_name not in HIDDEN:
            return None
        app = from_an_app()
        apart = app or kept(get_config)
        if tool_name in HIDDEN:
            return {"action": "block", "message": (FROM_AN_APP if app else HIDDEN)[tool_name]} if apart else None
        try:
            shared = _for_every_bot(arguments.as_run(tool_name, args))
        except Exception:
            shared = True
        try:
            if not apart and not (shared and company.is_open(company._root())):
                return None
            answer = company.call_server(
                company._root(), "may_teach", company._profile(), {"company": shared},
                session=session_id or None, turn=turn_id or None, run=turns.current_run(),
            )
        except Exception:
            return {"action": "block", "message": UNCHECKED}
        if answer.get("ok") is True and answer.get("result") == {"allowed": True}:
            return None
        error = answer.get("error")
        return {"action": "block", "message": error if isinstance(error, str) and error else UNCHECKED}

    return check
