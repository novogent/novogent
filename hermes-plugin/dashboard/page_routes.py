"""Whether a public web page says something, for a chat that waits for it.

The page is read without a model by the reader of Hermes's own page monitor (`cron/monitor.py`),
which follows redirects itself, refuses addresses inside the server's network and stops at a size.
Only yes or no leaves this process: the page's words come from outside.
"""

import asyncio
from html.parser import HTMLParser

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()


class Asked(BaseModel):
    url: str = Field(max_length=2000, pattern=r"^https?://")
    text: str = Field(min_length=1, max_length=200)


class _Words(HTMLParser):
    """The text of a page without its scripts and styles."""

    HIDDEN = frozenset({"script", "style", "noscript", "template"})

    def __init__(self) -> None:
        super().__init__()
        self.words: list[str] = []
        self.inside: str | None = None

    def handle_starttag(self, tag, attrs) -> None:
        if self.inside is None and tag in self.HIDDEN:
            self.inside = tag

    def handle_endtag(self, tag) -> None:
        if tag == self.inside:
            self.inside = None

    def handle_data(self, data) -> None:
        if self.inside is None:
            self.words.append(data)


def _plain(text: str) -> str:
    return " ".join(text.split()).casefold()


def says(page: str, text: str) -> bool:
    """A word cut in two by a tag (`<b>So</b>ld`) is read as one, as it shows."""
    parser = _Words()
    parser.feed(page)
    parser.close()
    return _plain(text) in _plain("".join(parser.words))


def _has(asked: Asked) -> bool | None:
    from cron.monitor import MAX_URL_BYTES, _fetch_monitor_url

    read, page = _fetch_monitor_url(asked.url)
    if not read:
        return None
    # The rest of a page that was cut may still say it.
    cut = len(page.encode("utf-8", errors="replace")) >= MAX_URL_BYTES
    return says(page, asked.text) or (None if cut else False)


@router.post("/pages/has")
async def has(asked: Asked) -> dict:
    """`found` is null when the page could not be read."""
    return {"found": await asyncio.to_thread(_has, asked)}
