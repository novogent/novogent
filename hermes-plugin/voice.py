"""The language a person speaks and the words they taught it, for Hermes's speech-to-text.

Hermes hears every recording in the one language a Bot's config names, but the people of a company
speak several. Novogent's transcription route labels a recording's source with the language of the
person who said it (`novogent:tr`), and the `pre_transcription` hook hands that language to
whichever provider transcribes it. A recording with no language keeps the Bot's own setting, which
Novogent leaves empty so the provider detects it. The person's own words travel beside the label,
which Hermes may log, under a key it names. No package-relative import: the dashboard route loads
this file by its path.
"""

import contextlib
import re
import secrets
import sys
import types
from typing import Any, Iterator, Optional

SOURCE = "novogent"
_LANGUAGE = re.compile(r"^[a-z]{2,3}$")

# Hermes loads this file once as the plugin and once for the dashboard route; both reach one table.
_SHARED = "novogent_speech_prompts"
_prompts: dict[str, str] = sys.modules.setdefault(_SHARED, types.ModuleType(_SHARED)).__dict__.setdefault(
    "prompts", {}
)


def with_words(prompt: Optional[str], words: Optional[str]) -> str:
    """The Bot's own hint and the person's words; the words last, since a long hint loses its start."""
    return " ".join(part.strip() for part in (prompt, words) if part and part.strip())


@contextlib.contextmanager
def source_for(language: Optional[str], words: Optional[str] = None) -> Iterator[str]:
    """The transcription source label that carries `language` and `words` to the hook."""
    code = language if language and _LANGUAGE.match(language) else ""
    if not words:
        yield f"{SOURCE}:{code}" if code else SOURCE
        return
    key = secrets.token_hex(8)
    _prompts[key] = words
    try:
        yield f"{SOURCE}:{code}:{key}"
    finally:
        _prompts.pop(key, None)


def language(source: Optional[str] = None, prompt: Optional[str] = None, **_: Any) -> Optional[dict[str, str]]:
    """`pre_transcription`: what Novogent's route asked for, and nothing for any other caller."""
    prefix, _, rest = (source or "").partition(":")
    if prefix != SOURCE:
        return None
    code, _, key = rest.partition(":")
    asked = {"language": code} if _LANGUAGE.match(code) else {}
    if words := _prompts.get(key):
        asked["prompt"] = with_words(prompt, words)
    return asked or None
