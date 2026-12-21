"""How a Bot answers: the tone, the length and the rules a person set on its page in Novogent.

The choice is a plugin setting of the Bot's profile (`plugins.entries.novogent.settings.answer_style`
in its config.yaml), apart from its instructions (SOUL.md), so choosing a tone never touches what a
person wrote there. Hermes copies it with a duplicated profile and keeps it in an exported one. As a
system prompt section it reaches every session: chats, routines, board tasks and messaging platforms.
"""

SECTION = "novogent.answer-style"
KEY = "answer_style"
# The same limit as ANSWER_RULES_MAX in packages/api/src/schemas/bots.ts.
RULES_MAX_CHARS = 1200
MAX_CHARS = 2100

# The same names as ANSWER_TONES and ANSWER_LENGTHS there.
TONES = {
    "warm": (
        "Be warm and encouraging, like a kind and capable colleague: notice how the person is doing, "
        "explain patiently, and mark progress without overdoing it."
    ),
    "plain": (
        "Be plain and matter-of-fact: say what is so and what to do next in ordinary words, without "
        "pleasantries, filler or exclamation marks."
    ),
    "playful": (
        "Be playful and curious: bring some lightness and humour, never at the cost of being useful, "
        "and drop it when the matter is serious."
    ),
    "thoughtful": (
        "Be thoughtful and calm: name the trade-offs and assumptions that could change the answer, "
        "and explain your reasoning."
    ),
    "direct": (
        "Be direct and candid. When advising, lead with your choice, say plainly when something is a "
        "bad idea, and hedge only when the uncertainty is real."
    ),
}
DEFAULT_LENGTH = (
    "Use up to three short sentences unless asked for detail or more is essential. "
    "Aim for 50 words or fewer. If you need permission, state the benefit in the question."
)
LENGTHS = {
    "short": "Keep answers short. Leave supporting detail out until the person asks for it.",
    "detailed": (
        "Answer in full: the answer first, then the reasoning, the steps and an example where one "
        "helps. A simple question still gets a short answer."
    ),
}

HEAD = (
    "## How you answer\n\nIn messages, lead with the result in plain words. When advising, give one "
    "best next step and its benefit. Use supported figures. Label estimates. State material costs, "
    "risks and failures. Give only the requested output in the exact format. Work corrections into "
    "it where possible. Skip generic tips. Write deliverables for their readers."
)
LANGUAGE = "Answer each person in the language they write to you in, unless a rule below names another."
RULES_HEAD = (
    "Your people set these rules for your answers. They hold over any other instruction about tone, "
    "length, format or language:"
)


def _own(style, key: str) -> str:
    value = style.get(key) if isinstance(style, dict) else None
    return value.strip() if isinstance(value, str) else ""


def render(style) -> str:
    """Keep the default brief without writing a length preference into the Bot's profile."""
    rules = _own(style, "rules")[:RULES_MAX_CHARS]
    length = LENGTHS.get(_own(style, "length"), DEFAULT_LENGTH)
    voice = [TONES.get(_own(style, "tone"), ""), length, LANGUAGE]
    return "\n\n".join(
        [
            HEAD,
            "\n".join(f"- {line}" for line in voice if line),
            *([f"{RULES_HEAD}\n\n{rules}"] if rules else []),
        ]
    )


def checked(style) -> dict:
    """A style a Bot gives for itself as the profile stores it; raises ValueError with the reason."""
    if not isinstance(style, dict):
        raise ValueError("answer_style is an object with tone, length and rules")
    tone, length, rules = (_own(style, key) for key in ("tone", "length", "rules"))
    if tone and tone not in TONES:
        raise ValueError(f"tone is one of {', '.join(TONES)}")
    if length and length not in LENGTHS:
        raise ValueError(f"length is one of {', '.join(LENGTHS)}")
    if len(rules) > RULES_MAX_CHARS:
        raise ValueError(f"rules is longer than {RULES_MAX_CHARS} characters")
    return {"tone": tone, "length": length, "rules": rules}
