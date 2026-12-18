"""The company layer in every Bot's sessions: the operating policy, the goals and the company tools.

The Novogent server writes files to `novogent/` in the Hermes root that every profile shares:
`operating-policy.md`, `goals.md` and `directory.md` (what each Bot keeps), which this plugin adds to
each new session's system prompt, `roles.json`, each Bot's own place in the organization,
`card-ratings.json`, each Bot's own section on how people took its cards, and `server.json`, the
server's loopback address and token, which the tools call it with (channel.py). A Bot
names itself by the profile its turn runs for, as Hermes reports it under a shared gateway too.
"""

import json
from pathlib import Path

# computer.py, sends.py and teammates.py reach the channel through this module, UNREACHABLE included.
from .channel import UNREACHABLE, call_server

POLICY_FILE = "operating-policy.md"
CONDUCT_FILE = "conduct.md"
# Sorts before the policy, so Hermes's limit for all plugin sections never drops it.
CONDUCT_SECTION = "novogent.conduct"
CONDUCT_MAX_CHARS = 2000
GOALS_FILE = "goals.md"
RATINGS_FILE = "card-ratings.json"
ROLES_FILE = "roles.json"
# A Bot's place: whom it reports to and who reports to it, sorted before the goals.
ROLE_SECTION = "novogent.role"
ROLE_MAX_CHARS = 1000
DIRECTORY_FILE = "directory.md"
# Between the goals and the cards: Hermes leaves the cards out before the directory.
DIRECTORY_SECTION = "novogent.work-owners"
DIRECTORY_MAX_CHARS = 2000
# Sorts after the goals, so it is the first section Hermes leaves out when the budget runs short.
CARDS_SECTION = "novogent.work-rated-cards"
CARDS_MAX_CHARS = 1500
# Hermes renders plugin sections sorted by id within 8000 characters in all; the goals section sorts
# after the policy (4000 at most), so it is the one Hermes leaves out when both are full.
GOALS_SECTION = "novogent.work-goals"
GOALS_MAX_CHARS = 3500

# The money a decision spends or commits; people see it as the decision's figure.
AMOUNT = {
    "type": "object",
    "description": (
        "The money the decision spends or commits, when it does: the sum as a number, its "
        "ISO 4217 currency code and, if it helps, a few words on what the sum covers, such as "
        '{"value": 4500, "currency": "TRY", "note": "2 weeks, 2 channels"}. Leave it out when '
        "no money is involved."
    ),
    "properties": {
        "value": {"type": "number", "minimum": 0},
        "currency": {"type": "string", "pattern": "^[A-Z]{3}$"},
        "note": {"type": "string", "maxLength": 80},
    },
    "required": ["value", "currency"],
    "additionalProperties": False,
}

RECORD_DECISION = {
    "name": "record_decision",
    "description": (
        "Record a decision you made, so people see it under Decisions and can reverse it. Use it "
        "for decisions you made yourself, at level 2 of the operating policy: choices other "
        "people or Bots will notice, or that spend money within the limit. A decision on the "
        "operating policy's closed list is never recorded here, even when you know the answer: "
        "bring it to a person with escalate."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "What you decided, in one line, in the language of the people you work with.",
                "maxLength": 200,
            },
            "detail": {
                "type": "string",
                "description": "Why, the options you passed over, and what it costs.",
                "maxLength": 4000,
            },
            "level": {
                "type": "integer",
                "enum": [1, 2],
                "description": "The decision's level in the operating policy.",
            },
            "card_id": {
                "type": "string",
                "description": "The Kanban card the decision belongs to, when it came from one.",
            },
            "amount": AMOUNT,
        },
        "required": ["title"],
        "additionalProperties": False,
    },
}


ESCALATE = {
    "name": "escalate",
    "description": (
        "Bring a decision on the policy's closed list to the company's people. Do it after you "
        "have done everything else you can. It returns at once: carry on with the rest of the work, "
        "and do not wait for the answer in this turn. The people answer from a notification or in "
        "Novogent, and the answer arrives later as a message in your Bot Chat (and as a comment on "
        "the card, when the work is a Kanban card). If nobody answers by the deadline, your silence "
        "default applies and you are told the same way. Check find_precedent first: a similar case "
        "a person already decided is decided and recorded, not escalated."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "The decision, as a question in one line, in the language of the people you work with.",
                "maxLength": 200,
            },
            "detail": {
                "type": "string",
                "description": "What you already did, and what each option means.",
                "maxLength": 4000,
            },
            "options": {
                "type": "array",
                "items": {"type": "string", "maxLength": 120},
                "minItems": 2,
                "maxItems": 6,
                "description": "The choices, each in a few words.",
            },
            "recommendation": {
                "type": "string",
                "description": "The option you recommend, written exactly as one of the options.",
            },
            "cost_of_waiting": {
                "type": "string",
                "description": "What waiting for the answer costs: money, time, a missed chance.",
                "maxLength": 500,
            },
            "silence_default": {
                "type": "string",
                "description": (
                    "The option that applies if nobody answers by the deadline, written exactly as "
                    "one of the options. When waiting is the safe course, make waiting one of the "
                    "options and name it here."
                ),
            },
            "deadline_minutes": {
                "type": "integer",
                "minimum": 1,
                "maximum": 43200,
                "description": "How long the people have to answer, in minutes from now.",
            },
            "card_id": {
                "type": "string",
                "description": "The Kanban card the decision holds, when the work is a card; it waits, parked, until the answer.",
            },
            "amount": AMOUNT,
            "for_owner": {
                "type": "boolean",
                "description": "True when you ask for something only an owner of the installation may allow, such as an install another person asked for: only an owner answers it, and the turn their answer starts runs with that owner's rights.",
            },
        },
        "required": [
            "title",
            "options",
            "recommendation",
            "cost_of_waiting",
            "silence_default",
            "deadline_minutes",
        ],
        "additionalProperties": False,
    },
}

ASK_REVIEW = {
    "name": "ask_review",
    "description": (
        "Ask the company's people to approve, change or skip options you prepared. They review "
        "them one by one and may add a note to a change. Use it for work a person should judge "
        "before it goes further, "
        "such as drafts to publish, candidates to contact or changes to choose among. It returns "
        "at once: carry on with the work that does not depend on it, and do not wait in this turn. "
        "Their verdicts arrive later as a message in your Bot Chat, and as a comment on the card "
        "when the work is a Kanban card."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "What you ask them to review, in one line, in the language of the people you work with.",
                "maxLength": 200,
            },
            "detail": {
                "type": "string",
                "description": "What the options are for and what you already did.",
                "maxLength": 4000,
            },
            "items": {
                "type": "array",
                "minItems": 1,
                "maxItems": 8,
                "description": "The options, each reviewed on its own.",
                "items": {
                    "type": "object",
                    "properties": {
                        "label": {
                            "type": "string",
                            "description": "The option in a few words, different from the others.",
                            "maxLength": 200,
                        },
                        "detail": {
                            "type": "string",
                            "description": "The option in full: the draft's text, the candidate's details.",
                            "maxLength": 2000,
                        },
                    },
                    "required": ["label"],
                    "additionalProperties": False,
                },
            },
            "card_id": {
                "type": "string",
                "description": "The Kanban card the review belongs to, when the work is a card.",
            },
            "amount": AMOUNT,
        },
        "required": ["title", "items"],
        "additionalProperties": False,
    },
}

UPDATE_DIRECTORY = {
    "name": "update_directory",
    "description": (
        "Say what you keep for the company, so teammates know to ask you about it. List the "
        "records, files, accounts, contacts and areas you look after, one per line, such as "
        "\"the customer list (sales/customers.md)\". Every Bot's next session lists it under Who "
        "keeps what. Send the whole entry each time, as it should read now; an empty text clears it."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "keeps": {
                "type": "string",
                "description": "What you keep, one thing per line, in English.",
                "maxLength": 600,
            },
        },
        "required": ["keeps"],
        "additionalProperties": False,
    },
}

RAISE_CARD = {
    "name": "raise_card",
    "description": (
        "Put a card on the company's Hub: a morning brief, a follow-up or a deadline. A follow-up "
        "is something a person should come back to (a promise they made, a thread waiting on their "
        "answer); a deadline is a date coming up. Raise one only when a person needs to know or "
        "act, one card per thing; a card "
        "you raised before that is still open stays as it is. People rate each card, postpone it "
        "or mark it done, and how they took your cards is in your instructions. It returns at once."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "kind": {
                "type": "string",
                "enum": ["brief", "follow_up", "deadline"],
                "description": "brief: the morning brief, which replaces your earlier one; follow_up; deadline.",
            },
            "title": {
                "type": "string",
                "description": "The card in one line, in the language of the people you work with.",
                "maxLength": 200,
            },
            "body": {
                "type": "string",
                "description": "The details in Markdown: what to do, by whom, with what you already know.",
                "maxLength": 4000,
            },
            "due_at": {
                "type": "string",
                "description": "When it falls due, ISO 8601 with the time zone offset (2026-12-05T17:00:00+03:00); needed for a deadline.",
            },
            "show_at": {
                "type": "string",
                "description": "When to show a follow-up, ISO 8601 with the offset, if not now.",
            },
            "card_id": {
                "type": "string",
                "description": "The Kanban card it is about, when there is one.",
            },
        },
        "required": ["kind", "title"],
        "additionalProperties": False,
    },
}

FIND_PRECEDENT = {
    "name": "find_precedent",
    "description": (
        "Find decisions the company already made on cases similar to yours. It searches the "
        "answers people gave to escalations, decisions Bots recorded, and reversals. When a person "
        "decided a similar case, "
        "follow it one level lower: decide and record it instead of escalating."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": "A few words the earlier decision would hold, such as 'hosting renewal'.",
                "minLength": 2,
                "maxLength": 200,
            },
        },
        "required": ["query"],
        "additionalProperties": False,
    },
}


REPORT_METRIC = {
    "name": "report_metric",
    "description": (
        "Record a company goal's current value, read from a file in the working folder. The "
        "company's people see this week's value beside last week's and the target. Name the goal by "
        "its id from the company goals in your instructions, and the file you read it from."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "goal": {
                "type": "string",
                "description": "The goal's id, such as goal-3f9a1c2b7d10.",
            },
            "value": {
                "type": "number",
                "description": "The value, in the goal's unit.",
            },
            "source_file": {
                "type": "string",
                "description": "The file you read it from, as a path inside the working folder, such as finance/revenue.md.",
                "maxLength": 300,
            },
            "note": {
                "type": "string",
                "description": "Anything the people should know about the value, in their language.",
                "maxLength": 500,
            },
        },
        "required": ["goal", "value", "source_file"],
        "additionalProperties": False,
    },
}

ASSIGN_WORK = {
    "name": "assign_work",
    "description": (
        "Hand part of the work to another Bot of the company as a Kanban card. The card wakes "
        "that Bot to do it. Naming a Bot in a message hands it nothing; this tool does. Name "
        "the goal or project the work serves by its id from the company goals in your instructions: "
        "the card then says why the work matters. The card runs in goal mode, so its Bot keeps at it "
        "until the work is done, unless you turn goal mode off for a quick task. The Bot writes its "
        "result in the card, and the board tells this chat when the card is done or blocked: do not "
        "ask the Bot to message you the result."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "assignee": {
                "type": "string",
                "description": "The profile name of the Bot that should do the work.",
            },
            "title": {
                "type": "string",
                "description": "The work in one line.",
                "maxLength": 200,
            },
            "body": {
                "type": "string",
                "description": "What to do, what you already know, and what done looks like.",
                "maxLength": 8000,
            },
            "goal": {
                "type": "string",
                "description": "The id of the goal the work serves, when no project is named.",
            },
            "project": {
                "type": "string",
                "description": "The id of the project the work is part of.",
            },
            "goal_mode": {
                "type": "boolean",
                "description": "Keep the Bot on the card until a judge finds it done. On unless turned off.",
            },
        },
        "required": ["assignee", "title", "body"],
        "additionalProperties": False,
    },
}


PUBLISH_REPORT = {
    "name": "publish_report",
    "description": (
        "Publish a report for the company's people to read under Company, Reports. It is the "
        "weekly review, the nightly review, or what a routine found, shown formatted and read aloud "
        "on request. Write the body in Markdown, in the language the company's people write to you "
        "in."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "The report in a few words, such as Week of 30 November.",
                "maxLength": 200,
            },
            "body": {
                "type": "string",
                "description": "The report itself, in Markdown.",
                "maxLength": 20000,
            },
            "kind": {
                "type": "string",
                "enum": ["weekly_review", "nightly_review", "report"],
                "description": "weekly_review or nightly_review when the review routine asks for it; report otherwise.",
            },
            "card_id": {
                "type": "string",
                "description": "The Kanban card the report is about, when it is about one.",
            },
        },
        "required": ["title", "body"],
        "additionalProperties": False,
    },
}


def _root() -> Path:
    from hermes_constants import get_default_hermes_root

    return get_default_hermes_root()


def _profile() -> str:
    from hermes_cli.profiles import current_profile_name

    return current_profile_name("default") or "default"


def read_policy(root: Path) -> str:
    """The policy the server rendered; empty, so no section, before a server has written one."""
    try:
        return (root / "novogent" / POLICY_FILE).read_text(encoding="utf-8")
    except OSError:
        return ""


def policy_section(_session_info) -> str:
    """Hermes's system prompt section: read at each new session, so a change reaches the next one."""
    return read_policy(_root())


def read_conduct(root: Path) -> str:
    """How every Bot works with people, as the server rendered it; empty before a server wrote it."""
    try:
        return (root / "novogent" / CONDUCT_FILE).read_text(encoding="utf-8")
    except OSError:
        return ""


def conduct_section(_session_info) -> str:
    return read_conduct(_root())


def read_goals(root: Path) -> str:
    """The goals the server rendered; empty, so no section, while the company has none."""
    try:
        return (root / "novogent" / GOALS_FILE).read_text(encoding="utf-8")
    except OSError:
        return ""


def goals_section(_session_info) -> str:
    return read_goals(_root())


def read_directory(root: Path) -> str:
    """What each Bot keeps, as the server rendered it; empty while no Bot keeps anything."""
    try:
        return (root / "novogent" / DIRECTORY_FILE).read_text(encoding="utf-8")
    except OSError:
        return ""


def directory_section(_session_info) -> str:
    return read_directory(_root())


def read_own_section(root: Path, name: str, profile: str) -> str:
    """The calling Bot's own entry in a file of sections by profile; empty while it has none."""
    try:
        sections = json.loads((root / "novogent" / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    section = sections.get(profile) if isinstance(sections, dict) else None
    return section if isinstance(section, str) else ""


def read_card_ratings(root: Path, profile: str) -> str:
    """The calling Bot's own section on its rated cards; empty while it has none."""
    return read_own_section(root, RATINGS_FILE, profile)


def cards_section(_session_info) -> str:
    return read_card_ratings(_root(), _profile())


def role_section(_session_info) -> str:
    """The calling Bot's place in the organization; empty while it has no line either way."""
    return read_own_section(_root(), ROLES_FILE, _profile())


def record_decision(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "record_decision", _profile(), args))


def escalate(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "escalate", _profile(), args))


def ask_review(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "ask_review", _profile(), args))


def find_precedent(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "find_precedent", _profile(), args))


def report_metric(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "report_metric", _profile(), args))


def assign_work(args: dict, **_kwargs) -> str:
    answer = call_server(_root(), "assign_work", _profile(), args)
    result = answer.get("result") if isinstance(answer, dict) else None
    if isinstance(result, dict) and isinstance(result.get("card_id"), str):
        result["follows"] = _follow_card(result["card_id"])
        if not result["follows"]:
            result["message"] = (
                f"{result.get('message', '')} This chat is not told when the card ends; "
                "read the card on the board when you need its result."
            ).strip()
    return json.dumps(answer)


def _follow_card(card_id: str) -> bool:
    """Subscribes the calling session to the card's ends with Hermes's own subscription for
    ``kanban_create``; the server makes the card through the board's REST route, which has none."""
    try:
        from hermes_cli.kanban_db_connect import connect_closing
        from tools.kanban_tools import _maybe_auto_subscribe
    except ImportError:
        return False
    try:
        with connect_closing() as conn:
            return bool(_maybe_auto_subscribe(conn, card_id))
    except Exception:
        return False


def publish_report(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "publish_report", _profile(), args))


def raise_card(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "raise_card", _profile(), args))


def update_directory(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "update_directory", _profile(), args))
