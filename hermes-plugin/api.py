"""The tools a Bot reads and changes Novogent with: every action the apps offer people.

Hermes has no tool that changes the application around it, and the Bot's terminal may run in a
container or on another machine, so the plugin forwards both tools to the Novogent server, which
runs the same procedures the apps call. The server finds the person whose message started the
turn and acts with that person's rights. A routine or a card has the rights of the person it runs
for, without an owner's settings or a person's own; a turn nobody stands behind only reads.
"""

import json
from pathlib import Path

# A run waits up to five minutes for an action that streams its progress (a backup, a tunnel);
# the call allows a little more and stays under Hermes's 420-second tool deadline.
RUN_TIMEOUT_S = 330

FIND_NOVOGENT_ACTION = {
    "name": "find_novogent_action",
    "description": (
        "Find the Novogent action that reads or changes a setting, with its input. "
        "Novogent's actions are everything its apps let people do: models and accounts, "
        "budgets, the operating policy, goals, routines, notifications, backups, remote access, "
        "Bots and their tools, files and the rest. Give a few English words such as "
        "'backup schedule' or 'bot model'; with no words it lists every area and its actions. "
        "Each action comes with what it does, its input, whose request it needs (`access`) and the "
        "file of your guide to read before you run it (`read`). Then run it with run_novogent_action."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "words": {
                "type": "string",
                "description": "A few English words for what you want to read or change.",
                "maxLength": 200,
            },
        },
        "required": [],
        "additionalProperties": False,
    },
}

RUN_NOVOGENT_ACTION = {
    "name": "run_novogent_action",
    "description": (
        "Run an action find_novogent_action gave you, to read or change a setting. "
        "Take its name and input from there, and read a setting before you "
        "change it. You act with the rights of the person whose message started this turn: the "
        "owner's settings change only when the owner asks, and a person's own (notifications, "
        "appearance) only when that person asks. A change is yours in the change log, where "
        "people see and undo it. Do what you were asked without asking for confirmation, and say "
        "in your reply what you changed."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "description": "The action's name as find_novogent_action gives it, such as backups.setSchedule.",
                "maxLength": 100,
            },
            "input": {
                "type": "object",
                "description": "The action's input, following the schema find_novogent_action gives; leave it out when it takes none.",
            },
            "key_files": {
                "type": "object",
                "description": (
                    "Only for a key or password you made yourself with code: each field find_novogent_action "
                    "lists under `ownKeys`, with the name of the file in its `key_folder` your code wrote the "
                    "value to. The value goes to the action without passing through this conversation, and "
                    "the file is deleted once it is saved. A person's own key is asked for with request_secret."
                ),
                "additionalProperties": {"type": "string", "maxLength": 100},
            },
        },
        "required": ["action"],
        "additionalProperties": False,
    },
}


def find(root, profile, args, call):
    """Asks the server for the actions that match; the answer is the server's."""
    return call(root, "find_novogent_action", profile, args)


def run(root, profile, args, session, call):
    """Runs the action on ``profile``'s behalf from ``session``, whose turn names who asked."""
    return call(root, "run_novogent_action", profile, args, session=session, timeout=RUN_TIMEOUT_S)


def _home() -> Path:
    from hermes_constants import get_hermes_home

    return Path(get_hermes_home())


def find_novogent_action(args: dict, **_kwargs) -> str:
    from . import company, key_files

    answer = find(company._root(), company._profile(), args, company.call_server)
    result = answer.get("result")
    actions = result.get("actions") if isinstance(result, dict) else None
    if isinstance(actions, list) and any(isinstance(each, dict) and each.get("ownKeys") for each in actions):
        try:
            result["key_folder"] = str(key_files.folder(_home()))
        except (OSError, key_files.KeyFileError):
            pass  # without a folder the card stays the way
    return json.dumps(answer)


def run_novogent_action(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company, key_files

    args = dict(args)
    files, paths = args.pop("key_files", None), []
    if files:
        try:
            args["secrets"], paths = key_files.read(_home(), files)
        except (OSError, key_files.KeyFileError) as error:
            said = str(error) if isinstance(error, key_files.KeyFileError) else "The key folder cannot be read."
            return json.dumps({"ok": False, "error": said})
    answer = run(company._root(), company._profile(), args, session_id, company.call_server)
    if answer.get("ok") is True:
        key_files.forget(paths)
    return json.dumps(answer)
