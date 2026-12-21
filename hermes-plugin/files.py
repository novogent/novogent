"""Where each Bot keeps the files it makes: its own folder in the company's working folder.

Each Bot keeps its work in `bots/<company Bot ID>/`, even when its profile changes names. The
server writes the current profile bindings and the working folder to `novogent/workspace.json`
in each Hermes root. A routine or a board task can start elsewhere, so use an absolute path.
"""

import json
import re
from pathlib import Path

WORKSPACE_FILE = "workspace.json"
# The same folder name as BOTS_FOLDER in packages/api/src/schemas/files.ts, which the Files page reads.
BOTS_FOLDER = "bots"
_PROFILE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
_BOT_ID = re.compile(r"b~[a-f0-9]{32}")

TEXT = """## Your files

Save every file you make for people (reports, documents, sheets, slides, pictures, charts, exports) in your own folder, {folder}, and make it first if it is missing. Each Bot keeps its work in {bots}/<its company Bot ID>/ inside the company's working folder, {root}, so people find files by the Bot that made them.

- Give one piece of work a subfolder of its own when it has several files, and name files plainly, such as q3-revenue-report.pdf.
- Edit a shared company file where it is instead of copying it into your folder. Read other Bots' folders freely; write only in your own.
- Scratch files nobody will read go in a temporary folder, not in the working folder."""


def workspace_for(hermes_root: Path, profile: str) -> tuple[str, str]:
    """The calling Bot's company ID and file instructions, read together for this turn."""
    if not isinstance(profile, str) or not _PROFILE.fullmatch(profile):
        return "", ""
    try:
        data = json.loads((hermes_root / "novogent" / WORKSPACE_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return "", ""
    if not isinstance(data, dict) or not isinstance(data.get("botIds"), dict):
        return "", ""
    bot_id = data["botIds"].get(profile)
    if not isinstance(bot_id, str) or not _BOT_ID.fullmatch(bot_id):
        return "", ""
    root = data.get("root")
    if not isinstance(root, str) or not Path(root).is_absolute():
        return bot_id, ""
    folder = Path(root) / BOTS_FOLDER / bot_id
    return bot_id, TEXT.format(folder=folder, bots=BOTS_FOLDER, root=root)
