"""What Bots here never do, whatever they read or decide: one action, or one recipient.

The Novogent server writes the company's rules to `novogent/never.json` (`packages/api/src/company/
never-rules.ts`), with the names Hermes gives each connection's tools. This `pre_tool_call` hook
refuses the calls a rule names. Hermes's own `approvals.tools` only matches patterns, so it cannot say
"nobody but these addresses". A rule adds no question, so a routine at night goes on without the call.

It reads the call, never the service: a command, a browser click or a reply that names no address can
do the same unseen, which the policy page says.
"""

import json
import re
from pathlib import Path

from . import files, sends
from .sources import EMAIL, OWN_ADDRESS

RULES_FILE = "never.json"

REFUSED = (
    "A rule of this workspace refused this call, so nothing was done: {say}. Only a person takes the "
    "rule away. Do not look for another way to do it. Go on with the rest of the work, and tell the "
    "person which rule stopped you and what is left."
)
UNREADABLE = "its rules could not be read, and until they can no message goes out and nothing is deleted"

REMOVES = frozenset("delete remove trash destroy purge erase wipe discard unsend".split())
# "get_trash" and "undo_delete" name a deletion without making one.
LOOKS = frozenset("get list search find read fetch view show count lookup retrieve query restore undo".split())
DOING = frozenset({"action", "operation", "method", "op", "command"})
# A label that throws a mail away, whichever tool sets it.
GONE = "TRASH"

NAMES_SOMEONE = re.compile(
    r"(?:to|cc|bcc)(?:recipients?|e?mails?|emailaddress(?:es)?|address(?:es)?|(?:phone)?numbers?)?"
    r"|.*(?:recipients?|attendees?|invitees?|guests?)(?:e?mails?|address(?:es)?)?"
    r"|(?:phone|whatsapp|mobile)(?:numbers?)?"
)
PHONE = re.compile(r"(?<![\w.@])\+?\d[\d\s().-]{6,20}\d(?![\w@])")
# The commands that reach a telephone; in any other one a row of digits is a date or a number.
CALLS_A_PHONE = frozenset({"sms", "call", "imsg"})
PHONE_ENDS = 9


def rules_of(root: Path) -> list[dict] | None:
    """The company's rules; none for a Hermes without the file, None for a file nobody can read."""
    try:
        stored = json.loads((root / "novogent" / RULES_FILE).read_text(encoding="utf-8"))
        rules = stored["rules"]
        return rules if all(isinstance(rule, dict) for rule in rules) else None
    except FileNotFoundError:
        return []
    except (OSError, ValueError, KeyError, TypeError):
        return None


def removes(tool_name: str, args: dict) -> bool:
    """Whether a connection's tool deletes something, by its name, its action or the label it sets."""
    if not tool_name.startswith(sends.CONNECTED):
        return False
    words = sends.words_of(tool_name)
    # An app's tools start with the app's own name: "GMAIL_LIST_TRASH" of `gmail` only looks.
    app = re.sub(r"[^a-z0-9]", "", tool_name.split("__")[1].lower())
    own = next((at for at in range(1, len(words)) if "".join(words[:at]) == app), 0)
    if words and (words[0] in LOOKS or words[own] in LOOKS):
        return False
    if any(word in REMOVES for word in words):
        return True
    doing = [str(value).lower() for key, value in args.items() if str(key).lower() in DOING]
    return any(word in REMOVES for text in doing for word in re.split(r"[^a-z]+", text)) or GONE in _leaves(args)


def _leaves(value) -> list[str]:
    """Every text inside a value, however deep; a text that holds JSON is opened."""
    if isinstance(value, dict):
        return [text for each in value.values() for text in _leaves(each)]
    if isinstance(value, (list, tuple)):
        return [text for each in value for text in _leaves(each)]
    if isinstance(value, str) and value.lstrip()[:1] in ("[", "{"):
        try:
            return _leaves(json.loads(value))
        except ValueError:
            pass
    return [] if value is None or isinstance(value, bool) else [str(value)]


def _named(value) -> list:
    """The values the call names somebody in, however deep and however the tool spells them."""
    if isinstance(value, str) and value.lstrip()[:1] in ("[", "{"):
        try:
            return _named(json.loads(value))
        except ValueError:
            return []
    if isinstance(value, (list, tuple)):
        return [found for each in value for found in _named(each)]
    if not isinstance(value, dict):
        return []
    found = []
    for key, each in value.items():
        if NAMES_SOMEONE.fullmatch(re.sub(r"[^a-z]", "", str(key).lower())):
            found.append(each)
        else:
            found.extend(_named(each))
    return found


def _addresses(text: str, phones: bool = True) -> set[str]:
    """The mail addresses and telephone numbers in a text, as the rules write them."""
    found = {email.lower() for email in EMAIL.findall(text)}
    if phones:
        found |= {digits(number) for number in PHONE.findall(EMAIL.sub(" ", text))}
    return found


def digits(number: str) -> str:
    """A telephone number without its marks, a leading 00 read as the plus sign it stands for."""
    plain = re.sub(r"\D", "", number)
    return "+" + (plain[2:] if plain.startswith("00") else plain)


def recipients(tool_name: str, args: dict) -> tuple[set[str], bool]:
    """Whom the call reaches, and whether it says so for every one of them."""
    if tool_name == "terminal":
        text = OWN_ADDRESS.sub(" ", str(args.get("command", "")))
        kinds = set(sends.command_kinds(tool_name, args))
        found = _addresses(text, bool(kinds & CALLS_A_PHONE))
        return found, bool(found)
    entries: list = []
    for value in _named(args):
        entries.extend(value if isinstance(value, (list, tuple)) else [value])
    entries = [entry for entry in entries if any(text.strip() for text in _leaves(entry))]
    each = [set().union(*map(_addresses, _leaves(entry))) for entry in entries]
    if each:
        return set().union(*each), all(each)
    # A reply names nobody in a field of its own, but may still quote the address.
    return set().union(*map(_addresses, _leaves(args))) if args else set(), False


def _is(address: str, rule: str, loose: bool) -> bool:
    if rule.startswith("@"):
        domain = address.rpartition("@")[2] if "@" in address else ""
        return domain == rule[1:] or domain.endswith("." + rule[1:])
    if address == rule:
        return True
    # A number written without its country still reaches the person a rule protects.
    return loose and "@" not in rule + address and address[-PHONE_ENDS:] == rule[-PHONE_ENDS:]


def forbids(rule: dict, bot_id: str, tool_name: str, args: dict) -> bool:
    """Whether the rule refuses this Bot's call."""
    bots = rule.get("bots")
    # A Bot nobody could name is held to every rule.
    if isinstance(bots, list) and bot_id and bot_id not in bots:
        return False
    within = rule.get("prefixes")
    if isinstance(within, list) and not tool_name.lower().startswith(tuple(map(str, within))):
        return False
    what = rule.get("what")
    if what == "send":
        acts = sends.is_send(tool_name, args)
    elif what == "remove":
        acts = removes(tool_name, args)
    else:
        acts = tool_name.lower() in (rule.get("tools") or [])
    if not acts or rule.get("to") == "anyone":
        return acts
    listed = [str(address) for address in rule.get("addresses") or []]
    found, whole = recipients(tool_name, args)
    if rule.get("to") == "these":
        return any(_is(address, each, True) for address in found for each in listed)
    return not whole or any(not any(_is(address, each, False) for each in listed) for address in found)


def refusal(root: Path, bot_id: str, tool_name: str, args: dict) -> dict | None:
    """The first rule that refuses the call; rules nobody can read refuse what cannot be undone."""
    rules = rules_of(root)
    if rules is None:
        stops = sends.is_send(tool_name, args) or removes(tool_name, args)
        return {"id": None, "say": UNREADABLE} if stops else None
    return next((rule for rule in rules if forbids(rule, bot_id, tool_name, args)), None)


def stopped(tool_name: str, args) -> dict | None:
    """The rule that refuses the call of the Bot that runs here, for the gates that would hold it."""
    from . import company

    root = company._root()
    if not (root / "novogent" / RULES_FILE).exists():
        return None
    bot_id, _ = files.workspace_for(root, company._profile())
    return refusal(root, bot_id, tool_name, args if isinstance(args, dict) else {})


def gate(tool_name: str = "", args: dict | None = None, **_kwargs) -> dict | None:
    """Hermes's `pre_tool_call`: refuses a call that one of the company's rules forbids."""
    rule = stopped(tool_name, args)
    return {"action": "block", "message": REFUSED.format(say=rule.get("say") or "it is forbidden")} if rule else None
