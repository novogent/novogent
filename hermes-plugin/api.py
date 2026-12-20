"""The tools a Bot reads and changes Novogent with: every action the apps offer people.

Hermes has no tool that changes the application around it, and the Bot's terminal may run in a
container or on another machine, so the plugin forwards both tools to the Novogent server, which
runs the same procedures the apps call. The server finds the person whose message started the
turn from the session and acts with that person's rights; a turn no person started (a routine, a
card, another Bot) gets what any member may do, without the owner's settings or a person's own.
"""

import json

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


def find_novogent_action(args: dict, **_kwargs) -> str:
    from . import company

    return json.dumps(find(company._root(), company._profile(), args, company.call_server))


def run_novogent_action(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company

    return json.dumps(run(company._root(), company._profile(), args, session_id, company.call_server))
