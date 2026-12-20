"""What a session's instructions no longer hold as it stands, told to the Bot in its conversation.

Hermes writes a plugin's prompt sections and the skills a Bot always uses (`skills.auto_load`) into a
session's system prompt once. `hermes sessions refresh-prompts` renews them, with one gap at 1.0.7:
when the Bot's SOUL.md, its skills or its teammates changed as well, a running session is rebuilt with
the old sections and the refresh counts as done (`_restore_or_build_system_prompt` in
`agent/conversation_loop.py`). And a routine's session never loads the skills a Bot always uses. So
each turn this compares what stands with the prompt Hermes stored for the session, and tells the rest
as a note (notes.py); a prompt that is up to date costs no words.
"""

from . import company, guide, notes, style

# Each section of the system prompt that can change while a chat goes on, with its note's tag.
STYLE_TAG = "novogent-style"
CONDUCT_TAG = "novogent-conduct"
POLICY_TAG = "novogent-policy"
SKILLS_TAG = "novogent-skills"

HEAD = (
    "Novogent changed this part of your instructions after this conversation began. It replaces the "
    "part of your instructions and any earlier note with the same heading:"
)
ALWAYS = (
    "The people you work for want these skills in use in all your work: {names}. Load each with "
    "skill_view before you go on, and follow it."
)
NOT_ALWAYS = (
    "These skills are no longer part of your instructions: {names}. Use one only when the work calls "
    "for it and it is in your list of skills."
)


def stored_prompt(session_id: str) -> str:
    """The system prompt Hermes keeps for the session; empty when there is none to read."""
    from persistence_assembly import open_persistence, profile_scope

    persistence = open_persistence(profile_scope(), eager=True)
    try:
        record = persistence.sessions.get(session_id)
        return (record.system_prompt or "") if record is not None else ""
    finally:
        persistence.close()


def always_used(loaded: list[str]) -> list[str]:
    """The skills the Bot's configuration loads into every session, without any it cannot read."""
    from agent.skill_commands import build_auto_load_prompt, resolve_auto_load_skills

    always = resolve_auto_load_skills()
    # Reading them all tells which of them are there; needed only when the prompt lacks one.
    return always if set(always) <= set(loaded) else build_auto_load_prompt()[1]


def _loaded_mark(name: str) -> str:
    """How Hermes opens a skill it loaded by itself (`build_auto_load_prompt`)."""
    return f'The "{name}" skill is auto-loaded via config (skills.auto_load).'


def _loaded(prompt: str) -> list[str]:
    """The skills a system prompt says Hermes loaded by itself."""
    before, after = _loaded_mark("\0").split("\0")
    return [part.rsplit(before, 1)[1] for part in prompt.split(after)[:-1] if before in part]


def skills_note(prompt: str) -> str:
    """What to tell about the skills always in use; empty while the prompt holds exactly those.

    Novogent's guide is left out: guide.py tells its text itself.
    """
    loaded = _loaded(prompt)
    always = always_used(loaded)
    missing = [name for name in always if name not in loaded and name != guide.QUALIFIED]
    dropped = [name for name in loaded if name not in always and name != guide.QUALIFIED]
    return "\n".join(
        [
            *([ALWAYS.format(names=", ".join(missing))] if missing else []),
            *([NOT_ALWAYS.format(names=", ".join(dropped))] if dropped else []),
        ]
    )


def due(prompt: str, sections, skills: str, history, turn_id="") -> str:
    """The notes the conversation needs: each section and the skills, unless it holds them already."""
    told = []
    for tag, text in sections:
        text = text.strip()
        held = notes.held_version(tag, history)
        # A later note outdates the prompt, so once there is one it alone says what the Bot holds.
        if not text or (held is None and text in prompt):
            continue
        told.append(notes.due(tag, f"{HEAD}\n\n{text}", history, turn_id))
    if skills or notes.held_version(SKILLS_TAG, history) is not None:
        stands = skills or "Your skills stand as your instructions say."
        told.append(notes.due(SKILLS_TAG, stands, history, turn_id))
    return "\n\n".join(note["context"] for note in told if note)


def telling(read_style, in_child=lambda: False):
    """The `pre_llm_call` hook; `read_style` reads the stored way of answering."""

    def tell(session_id="", conversation_history=None, turn_id="", **_kwargs):
        # A helper a Bot hands a step to works from its own brief, without the Bot's skills.
        if not session_id or in_child():
            return None
        try:
            prompt = stored_prompt(str(session_id))
            if not prompt:
                return None
            sections = (
                (STYLE_TAG, style.render(read_style())),
                (CONDUCT_TAG, company.conduct_section({})),
                (POLICY_TAG, company.policy_section({})),
            )
            context = due(prompt, sections, skills_note(prompt), conversation_history, turn_id)
        except Exception:
            # A store that cannot be read costs the Bot the note, never the turn.
            return None
        return {"context": context} if context else None

    return tell
