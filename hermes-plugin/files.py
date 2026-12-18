"""Where each Bot keeps the files it makes: its own folder in the company's working folder.

Every Bot writes to `bots/<profile>/` inside the working folder, so the Files page can show and
filter the work by the Bot that made it. The Novogent server writes the working folder's absolute
path to `novogent/workspace.json` in the Hermes root; the section names it absolutely, because a
routine or a board task runs in another working directory than a Bot Chat.
"""

import json
import re
from pathlib import Path

SECTION = "novogent.files"
WORKSPACE_FILE = "workspace.json"
# The same folder name as BOTS_FOLDER in packages/api/src/schemas/files.ts, which the Files page reads.
BOTS_FOLDER = "bots"
_PROFILE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")

TEXT = """## Your files

Save every file you make for people (reports, documents, sheets, slides, pictures, charts, exports) in your own folder, {folder}, and make it first if it is missing. Each Bot keeps its work in {bots}/<its profile name>/ inside the company's working folder, {root}, so people find files by the Bot that made them.

- Give one piece of work a subfolder of its own when it has several files, and name files plainly, such as q3-revenue-report.pdf.
- Edit a shared company file where it is instead of copying it into your folder. Read other Bots' folders freely; write only in your own.
- Scratch files nobody will read go in a temporary folder, not in the working folder."""


def read_root(hermes_root: Path) -> str:
    """The working folder the server named; empty before a server has written one."""
    try:
        data = json.loads((hermes_root / "novogent" / WORKSPACE_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    root = data.get("root") if isinstance(data, dict) else None
    return root if isinstance(root, str) and Path(root).is_absolute() else ""


def _hermes_root() -> Path:
    from hermes_constants import get_default_hermes_root

    return get_default_hermes_root()


def render(root: str, profile: str) -> str:
    """The section for `profile`'s sessions; empty without a working folder or a valid profile."""
    if not root or not _PROFILE.match(profile):
        return ""
    folder = str(Path(root) / BOTS_FOLDER / profile)
    return TEXT.format(folder=folder, bots=BOTS_FOLDER, root=root)


def section(session_info) -> str:
    """Hermes calls this once for each new session of any platform."""
    profile = str(session_info.get("profile_name") or "default").strip()
    return render(read_root(_hermes_root()), profile)
