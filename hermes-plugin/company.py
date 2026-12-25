"""The company layer in every Bot's sessions: the operating policy and the company tools.

The Novogent server writes files to `novogent/` in the Hermes root that every profile shares:
`operating-policy.md` and `conduct.md`, which this plugin adds to each session's system prompt; the
company facts, which facts.py tells in the conversation: `goals.md`, `directory.md` (what each Bot
keeps), `roles.json` (each Bot's place in the organization) and `card-ratings.json` (how people took
each Bot's cards); and `server.json`, the server's loopback address and token, which the tools call it
with (channel.py). A Bot names itself by the profile its turn runs for, as Hermes reports it under a
shared gateway too.
"""

import json
from pathlib import Path

# computer.py, sends.py and teammates.py reach the channel through this module, UNREACHABLE included.
from . import channel
from .channel import UNREACHABLE, is_open

# What a Bot raises is for somebody in the conversation it comes from.
_RAISES = frozenset(
    {"record_decision", "escalate", "ask_review", "ask_to_take_over", "hold_send", "raise_card"}
)
UNPLACED = (
    "Novogent could not tell which conversation this comes from, so nothing was recorded. Say it in "
    "your reply here instead."
)

# Every plugin's sections share one limit that grows with the model's window and is never below 8000
# characters. Hermes puts a note in place of one that does not fit, so the caps here and in style.py
# add up to less (tests/test_prompt_budget.py).
POLICY_SECTION = "novogent.operating-policy"
POLICY_FILE = "operating-policy.md"
POLICY_MAX_CHARS = 4000
CONDUCT_SECTION = "novogent.conduct"
CONDUCT_FILE = "conduct.md"
CONDUCT_MAX_CHARS = 1500

# The company facts (facts.py), each with the length the server renders it within.
ROLES_FILE = "roles.json"
ROLE_MAX_CHARS = 1000
DIRECTORY_FILE = "directory.md"
DIRECTORY_MAX_CHARS = 2000
GOALS_FILE = "goals.md"
GOALS_MAX_CHARS = 3500
RATINGS_FILE = "card-ratings.json"
CARDS_MAX_CHARS = 1500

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
        "Record a decision your policy leaves to you, so people see and can reverse it. Use it "
        "for decisions you made yourself, at level 2 of the operating policy: choices other "
        "people or Bots will notice, or that spend money within the limit. People find them under "
        "Decisions. A decision on the operating policy's closed list goes to a person with escalate, "
        "unless find_precedent lists a permission that covers it, which you name in under, or shows "
        "that a person already decided the same kind of case and nobody reversed it: then follow it, "
        "record it here and name that decision in detail."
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
            "under": {
                "type": "string",
                "maxLength": 64,
                "description": "The id of the permission from find_precedent that leaves this kind of decision to you.",
            },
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
        "default applies and you are told the same way, but only for a decision about 'none'. Any "
        "other stays open until a person answers, and until then you act on none of its options. Check find_precedent first: a similar case "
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
                "description": "The choices, each in a few words. Leave them, the recommendation and the silence default out with an action: Novogent asks the owner to allow it or not.",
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
            "about": {
                "type": "string",
                "enum": [
                    "spending",
                    "sending",
                    "deleting",
                    "access",
                    "legal",
                    "account-health",
                    "goal-conflict",
                    "other",
                    "none",
                ],
                "description": (
                    "What the decision is about: money, a message to somebody outside, something "
                    "deleted, access given to anyone, a legal matter, the standing of an account, "
                    "two goals that conflict, or other. Say 'none' only when no option does any of "
                    "these and each can be taken back."
                ),
            },
            "silence_default": {
                "type": "string",
                "description": (
                    "Only with about 'none', and needed there: the option that applies if nobody "
                    "answers by the deadline, written exactly as one of the options. When waiting is the safe course, make waiting one of the "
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
                "description": "True when only an owner of the installation may allow it, such as an install another person asked for. Only an owner answers, and the answer gives you none of their rights, so name the action and its input to have it run.",
            },
            "action": {
                "type": "string",
                "maxLength": 100,
                "description": "With for_owner: the one Novogent action to have run, by its name from find_novogent_action. An owner allows it once, allows you it from now on, or refuses. Novogent makes this call, never you; allowed from now on, you run the later ones yourself without escalating.",
            },
            "input": {
                "type": "object",
                "description": "The whole input of that action, exactly as it should run.",
            },
            "from_now_on": {
                "type": "object",
                "description": (
                    "Give it when this kind of decision will come again, as in a routine or a plan of "
                    "several steps, so one answer settles all of them. The person can then say yes to "
                    "your recommendation and leave the later ones to you. Ask for no more than the work needs."
                ),
                "properties": {
                    "covers": {
                        "type": "string",
                        "minLength": 10,
                        "maxLength": 300,
                        "description": (
                            "Which decisions you would make yourself, in one sentence with its limits, in "
                            "the person's language, such as 'Renewing our existing domains'. Keep what was "
                            "said in private out of it."
                        ),
                    },
                    "actions": {
                        "type": "array",
                        "maxItems": 10,
                        "items": {"type": "string", "maxLength": 100},
                        "description": "The owner's actions of Novogent that work takes, by their names from find_novogent_action. Only an owner can then answer.",
                    },
                    "each": {
                        **AMOUNT,
                        "description": "The most one such decision may spend. Leave it out when none spends money: the permission then covers no spending.",
                    },
                    "days": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 365,
                        "description": "How long it holds; 90 days when you leave it out.",
                    },
                },
                "required": ["covers"],
                "additionalProperties": False,
            },
        },
        "required": ["title", "cost_of_waiting", "deadline_minutes"],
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
        "\"the customer list (sales/customers.md)\". Every Bot reads it under Who keeps what from its "
        "next turn on. Send the whole entry each time, as it should read now; an empty text clears it."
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
        "or mark it done, and how they took your cards is in your company facts. Say in why, sources "
        "and replies what they need to answer without asking you again. A reply opens a new topic "
        "with you that starts with this card, and you begin at once. It returns at once."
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
            "why": {
                "type": "string",
                "description": (
                    "Why you raise it now, in one to three sentences. Never quote or retell what "
                    "somebody said in a private chat; everyone who works with you may read the card."
                ),
                "maxLength": 400,
            },
            "sources": {
                "type": "array",
                "maxItems": 5,
                "description": "Where it comes from, so a person can check: the mail, the page, the report.",
                "items": {
                    "type": "object",
                    "properties": {
                        "title": {
                            "type": "string",
                            "description": "What it is, such as 'Mail from the printer, 2 December'.",
                            "maxLength": 120,
                        },
                        "link": {
                            "type": "string",
                            "description": (
                                "An https address, or a page of Novogent: /bots/<id>, "
                                "/company/reports/<id> or /company/decisions/<id>."
                            ),
                            "maxLength": 1000,
                        },
                    },
                    "required": ["title", "link"],
                    "additionalProperties": False,
                },
            },
            "replies": {
                "type": "array",
                "maxItems": 3,
                "description": (
                    "Up to three answers a person can press, each a few words said by them to you "
                    "('Remind me on Friday'). You act on one at once, so word one that would send "
                    "something outside the company as a draft: 'Write him a yes', not 'Say yes'."
                ),
                "items": {"type": "string", "maxLength": 60},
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
        "Find how the company decided a similar case, before you escalate one. It searches the "
        "answers people gave to escalations, decisions Bots recorded, and reversals, and lists the "
        "kinds of decision a person left to you from now on. When a person decided a similar case or "
        "a permission covers it, decide and record it instead of escalating."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": (
                    "Two to five words that name the case, such as 'hosting renewal', in the language "
                    "people decide in here. Any form of a word is found."
                ),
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
        "its id in your company facts, and the file you read it from."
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
                "description": "The value, in the goal's unit; for a yes or no goal, 1 for yes and 0 for no.",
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
        "Hand work to another Bot as a card; naming a Bot in a message hands it nothing. The "
        "card is on the company's Kanban board and wakes that Bot to do it. Name "
        "the goal or project the work serves by its id in your company facts: "
        "the card then says why the work matters. The card runs in goal mode, so its Bot keeps at it "
        "until the work is done, unless you turn goal mode off for a quick task. The Bot writes its "
        "result in the card, and the board tells this chat when the card is done or blocked: do not "
        "ask the Bot to message you the result. For work that several Bots do, give title and parts "
        "in one call instead of assignee and body: the parts become one plan, those with nothing to "
        "wait for start side by side, and you are told once, when every part has stopped."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "parts": {
                "type": "array",
                "minItems": 2,
                "maxItems": 10,
                "description": (
                    "The parts of the work, in order, each on another Bot than you. A part's card is "
                    "given the results of the parts it starts after."
                ),
                "items": {
                    "type": "object",
                    "properties": {
                        "assignee": {
                            "type": "string",
                            "description": "The profile name of the Bot that does this part.",
                        },
                        "title": {"type": "string", "maxLength": 200},
                        "body": {
                            "type": "string",
                            "description": "What this part does, and what done looks like.",
                            "maxLength": 8000,
                        },
                        "after": {
                            "type": "array",
                            "items": {"type": "integer", "minimum": 1},
                            "description": (
                                "The numbers of the earlier parts it starts after, counted from 1. "
                                "Leave it out for a part that can start now."
                            ),
                        },
                        "goal_mode": {"type": "boolean"},
                        "done_when": {
                            "type": "array",
                            "items": {"type": "string", "maxLength": 300},
                            "maxItems": 5,
                        },
                        "checked_by": {"type": "string"},
                    },
                    "required": ["assignee", "title", "body"],
                    "additionalProperties": False,
                },
            },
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
            "done_when": {
                "type": "array",
                "items": {"type": "string", "maxLength": 300},
                "maxItems": 5,
                "description": "What done means, in two to five plain lines that somebody can check.",
            },
            "checked_by": {
                "type": "string",
                "description": (
                    "Another Bot, named like assignee, that checks the work against done_when before the "
                    "card is done. For work that leaves the company, numbers people act on, or when a "
                    "person asks for a check. Leave it out otherwise."
                ),
            },
        },
        "required": ["title"],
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


def _group_title(session_id: str) -> str | None:
    """The title of a Bot's seat in a group (`Group: <room id>`), a hidden session the server knows
    the group by; None for any other session."""
    from persistence_assembly import open_persistence, profile_scope

    persistence = open_persistence(profile_scope(), eager=True)
    try:
        record = persistence.sessions.get(session_id)
        return record.title if record is not None and record.source == "bot_room" else None
    finally:
        persistence.close()


def call_server(root: Path, name: str, profile: str, args: dict, *, session: str | None = None, **more) -> dict:
    """`channel.call_server`, with the group named for a tool that raises something from its seat."""
    chat = session or channel.CALL.get()[0]
    if name in _RAISES and chat:
        try:
            title = _group_title(chat)
        except Exception:
            return {"ok": False, "error": UNPLACED}
        if title:
            more["session_title"] = title
    return channel.call_server(root, name, profile, args, session=session, **more)


def read_text(root: Path, name: str) -> str:
    """A file the server rendered for every Bot; empty before it wrote one or while it says nothing."""
    try:
        return (root / "novogent" / name).read_text(encoding="utf-8")
    except OSError:
        return ""


def policy_section(_session_info) -> str:
    """Hermes reads a section when a session builds its prompt; standing.py tells a running chat the rest."""
    return read_text(_root(), POLICY_FILE)


def conduct_section(_session_info) -> str:
    """How every Bot works with people."""
    return read_text(_root(), CONDUCT_FILE)


def read_own_section(root: Path, name: str, bot_id: str) -> str:
    """The calling Bot's own entry in a file of sections by company Bot ID; empty while it has none."""
    try:
        sections = json.loads((root / "novogent" / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    section = sections.get(bot_id) if isinstance(sections, dict) else None
    return section if isinstance(section, str) else ""


def record_decision(args: dict, session_id: str | None = None, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "record_decision", _profile(), args, session=session_id))


def escalate(args: dict, session_id: str | None = None, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "escalate", _profile(), args, session=session_id))


def ask_review(args: dict, session_id: str | None = None, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "ask_review", _profile(), args, session=session_id))


def find_precedent(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "find_precedent", _profile(), args))


def report_metric(args: dict, **_kwargs) -> str:
    return json.dumps(call_server(_root(), "report_metric", _profile(), args))


# The reply can be lost after the card is made; the server knows a repeat within the turn.
_HANDOVER_UNKNOWN = (
    "Novogent did not answer, so the card may or may not be on the board. Call assign_work once more "
    "in this turn with exactly the same arguments: a repeat never opens a second card."
)


def assign_work(args: dict, **_kwargs) -> str:
    answer = call_server(_root(), "assign_work", _profile(), args)
    if answer.get("error") == UNREACHABLE:
        return json.dumps({"ok": False, "error": _HANDOVER_UNKNOWN})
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
