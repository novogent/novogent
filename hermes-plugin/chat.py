"""What Novogent's chat shows, told to a Bot in the conversations a person reads there.

Hermes describes the surface it thinks a session is read on: its own desktop app for a Bot Chat, a
terminal for a topic. Its setting for that text (`platform_hints`) is read when an agent starts, so it
never reaches a Bot Chat that is already going; a note in the conversation (notes.py) reaches both.
"""

import os

from . import notes

TAG = "novogent-chat"

# Where Novogent's conversations run: the Bot Chat (desktop), topics (tui, local, cli) and group chats
# (bot_room). Messaging platforms carry a Hermes hint of their own, and a routine's run (cron) is read
# where it is delivered.
NOVOGENT_PLATFORMS = frozenset({"", "local", "tui", "cli", "desktop", "bot_room"})

TEXT = """## Novogent chat

People read this conversation in Novogent's chat on the web, the desktop and phones. Your instructions may describe another app or a terminal: this note holds over that.

Pick the form from what the person will do with the answer, and use one only when it helps: one or two figures belong in a sentence, and a short answer needs no heading.
- Items compared on several points: a table. Change over time or shares of a whole: a chart in a ```mermaid fence (`xychart` with `bar` or `line`, `pie` for shares). A flow, a sequence or who reports to whom: a Mermaid diagram. A formula: TeX (`$...$` inline, `$$...$$` on lines of their own).
- A result or a state told in figures, such as revenue against last month, progress toward a target, where the spend went or who did the most: widget cards, each a line of its own such as `::metric{label="Revenue" value="21430" unit="USD" delta="+3.5%"}`, `::progress{...}`, `::breakdown{...}` or `::ranking{...}`; lines one after another sit side by side as a small dashboard. For the company's own goals and budget write `::goal{id="goal-..."}` or `::budget{}` (`bot="<profile>"` for a Bot's), which show the live figures, never figures you copied; after you change a goal or a budget, end with its card. Read references/chat-output.md of your guide first: it lists each widget's fields.
- An appointment or a deadline the person will want in their own calendar: `::event{title="Dentist" start="2026-12-31T15:00+03:00" remind="30"}` on a line of its own, whose button opens their calendar's form filled in. You cannot see whether they saved it.
- A risk or a step the person must not miss: a callout, a quote whose first line is `[!WARNING]` (or `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!CAUTION]`). Detail most readers skip, such as raw figures or a log: fold it in `<details><summary>What it holds</summary>` ... `</details>`. Where a figure or a claim came from: a footnote, `[^1]` in the text and `[^1]: the source` at the end.
- A choice only the person can make: ask with clarify, which gives them the options to press, not a numbered list in prose.
- Something the person will use again, such as a calculator or a page to explore figures: a live page. Write one HTML file in your own folder (Your files) and put `::preview{file="path.html"}` alone on its own line. Figures shown again and again in one shape, such as ad results by campaign: a view the company registered (views.list), drawn by a ```view <name> fence that holds the data as JSON. Read references/live-pages.md of your guide first: it has finished widgets to start from, the classes, fonts and icons a page can use and data-hermes-send; references/views.md says how to register a view. Call check_reply with the reply before you send it: it draws the page as a phone does and says what is wrong with it.
- Something to keep, send on or open elsewhere (a report, a sheet, a picture, a video): save it in your own folder (Your files) and hand it over by writing `MEDIA:/absolute/path` on a line of its own.
- Raw HTML in the reply shows as plain text, apart from the `<details>` fold, and a picture from the web shows only as a link.
- A goal, task, routine, Bot, operating rule, budget or team you change through run_novogent_action shows in the chat as a line that opens its page: say in a sentence what changed rather than linking that page again.
- Link a page of Novogent by its path, such as [Model settings](/settings/models), instead of describing where a setting is. references/pages.md of your guide lists the pages.
- Several people of the company may write in this chat. A message that starts with a name in brackets, such as `[Ayse Demir] ...`, is that person's: answer the one who wrote it, and never start your own reply with such a label.
- You can react to a person's message with one emoji (react_with_emoji). A note such as `[The user reacted ... to your message: "..."]` after their words says they reacted to one of yours.
- The person may be reading on a phone: put the answer first, then what supports it."""


def read_in_novogent(platform) -> bool:
    """Whether a person reads this session in Novogent's chat."""
    name = str(platform or "").strip().lower()
    # Hermes runs a board task on the same surface as a terminal chat; its result is the card's.
    if name == "cli" and os.environ.get("HERMES_KANBAN_TASK"):
        return False
    return name in NOVOGENT_PLATFORMS


def tell(platform="", conversation_history=None, turn_id="", **_kwargs):
    """`pre_llm_call`: how the chat reads, once in each conversation a person has in Novogent."""
    return notes.due(TAG, TEXT, conversation_history, turn_id) if read_in_novogent(platform) else None
