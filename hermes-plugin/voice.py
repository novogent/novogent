"""The language a person speaks, for Hermes's speech-to-text.

Hermes hears every recording in the one language a Bot's config names, but the people of a company
speak several. Novogent's transcription route labels a recording's source with the language of the
person who said it (`novogent:tr`), and the `pre_transcription` hook hands that language to
whichever provider transcribes it. A recording with no language keeps the Bot's own setting, which
Novogent leaves empty so the provider detects it. No package-relative import: the dashboard route
loads this file by its path.
"""

import re
from typing import Any, Optional

SOURCE = "novogent"
_LANGUAGE = re.compile(r"^[a-z]{2,3}$")


def source_for(language: Optional[str]) -> str:
    """The transcription source label that carries `language` to the hook."""
    return f"{SOURCE}:{language}" if language and _LANGUAGE.match(language) else SOURCE


def language(source: Optional[str] = None, **_: Any) -> Optional[dict[str, str]]:
    """`pre_transcription`: the language Novogent's route asked for, and nothing for any other caller."""
    prefix, _, code = (source or "").partition(":")
    if prefix != SOURCE or not _LANGUAGE.match(code):
        return None
    return {"language": code}
