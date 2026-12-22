"""The company as it stands, told to a Bot in its conversation.

Where the Bot saves its files, its place in the organization, the goals, what each Bot keeps and how
people took its cards change while a chat goes on. As a note in the conversation (notes.py) a change
reaches the next turn of every session, and no chat rebuilds its prompt for it.
"""

from . import apart, company, files, notes

TAG = "novogent-company"
# Room the fence and the heading take besides the parts.
PARTS_MAX_CHARS = notes.NOTE_MAX_CHARS - 600

HEAD = (
    "Company facts from Novogent, as they stand now. Novogent adds them, not the person you talk "
    "with: use them without mentioning this note. They replace any earlier note of this kind."
)
NOTHING = (
    "Novogent has no company facts for you any more: what an earlier note of this kind said no "
    "longer holds."
)


def gather(root, profile: str) -> list[str]:
    """Each part the server wrote for `profile`, in the order a Bot needs them; empty ones left out."""
    bot_id, instructions = files.workspace_for(root, profile)
    # Whoever writes through a messaging app has no account here, so the server's own actions refuse
    # them these two as well.
    guest = apart.from_an_app()
    parts = (
        instructions,
        company.read_own_section(root, company.ROLES_FILE, bot_id) if bot_id else "",
        "" if guest else company.read_text(root, company.DIRECTORY_FILE),
        "" if guest else company.read_text(root, company.GOALS_FILE),
        company.read_own_section(root, company.RATINGS_FILE, bot_id) if bot_id else "",
    )
    kept, length = [], 0
    for part in (each.strip() for each in parts):
        # The server's limits leave room for all of them; only a very long folder path passes it, and
        # one part left out is better than Hermes moving the whole note into a file.
        if part and length + len(part) + 2 <= PARTS_MAX_CHARS:
            kept.append(part)
            length += len(part) + 2
    return kept


def render(root, profile: str) -> str:
    """The note's text for `profile`; empty when the server wrote nothing for it."""
    parts = gather(root, profile)
    return "\n\n".join([HEAD, *parts]) if parts else ""


def tell(conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: the company facts, when this conversation does not hold them as they stand."""
    text = render(company._root(), company._profile())
    if text:
        return notes.due(TAG, text, conversation_history, turn_id)
    # Facts that were told and are gone now would otherwise stand for as long as the chat does.
    if notes.held_version(TAG, conversation_history) is None:
        return None
    return notes.due(TAG, NOTHING, conversation_history, turn_id)
