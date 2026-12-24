"""The company folder's files beyond Hermes's managed-files routes.

Hermes's `/api/files*` routes list, read, make folders and delete inside the folder
`HERMES_DASHBOARD_FILES_ROOT` names, up to 100 MB a file and with no move, search or history. These
routes add what they lack, confined to the same folder: a resumable upload up to 300 MB, move and
rename, a trash a delete is undone from, name search, a filtered list of every file under a folder,
how many entries a listing's folders hold, a file's git history and reads of any size with Range.
Paths are relative to the folder, written with `/`.
"""

from __future__ import annotations

import heapq
import json
import os
import re
import secrets
import shutil
import subprocess
import threading
import time
import unicodedata
from pathlib import Path, PurePosixPath
from typing import Any, Iterator, Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

ROOT_ENV = "HERMES_DASHBOARD_FILES_ROOT"
MAX_UPLOAD_BYTES = 300 * 1024 * 1024
MAX_CHUNK_BYTES = 16 * 1024 * 1024
TRASH_KEEP_SECS = 30 * 24 * 3600
UPLOAD_KEEP_SECS = 2 * 24 * 3600
SEARCH_LIMIT = 200
FIND_LIMIT = 500
# A walk of the folder stops after this long, so one slow disk cannot hold a request for minutes.
WALK_SECONDS = 15
# A search stops after this many entries so one huge folder cannot hold a request for minutes.
SEARCH_SCAN_MAX = 200_000
HISTORY_LIMIT = 100
# Counting what a listing's folders hold stops after this long, so a listing is never held for it.
COUNT_SECONDS = 3
# A content search reads text files up to this size, this much in all and for this long.
CONTENT_FILE_MAX = 2 * 1024 * 1024
CONTENT_SCAN_BYTES = 256 * 1024 * 1024
CONTENT_SECONDS = 20
SNIPPET_MAX = 400
# Names Hermes's own writes refuse too: an env file holds secrets, `.git` is the repository itself.
_REFUSED_NAME = re.compile(r"^\.env(\..*)?$", re.IGNORECASE)
# The spellings of `.git` that macOS and Windows disks open as the same entry.
_GIT_NAME = re.compile(r"^(\.git|git~1)[ .]*(:.*)?$", re.IGNORECASE)
_GIT_IGNORED = re.compile("[\u200c-\u200f\u202a-\u202e\u2060\u206a-\u206f\ufeff]")
_ID = re.compile(r"^[0-9a-f]{24}$")
# Files Hermes reads to a Bot as instructions once it opens anything beside them. The same list as in
# packages/api/src/files/upload-names.ts (tests/test_files.py compares them).
_INSTRUCTIONS = frozenset({
    "agents.override.md", "agents.md", "claude.md", ".cursorrules", ".hermes.md", "hermes.md",
})
_TOOL_FOLDERS = frozenset({"node_modules", "__pycache__"})
_NAME_END = re.compile("[\\s.\ufeff]+$")

router = APIRouter()


def _home() -> Path:
    from hermes_constants import get_hermes_home

    return Path(get_hermes_home())


def _state(kind: str) -> Path:
    folder = _home() / "novogent" / kind
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def _root() -> Path:
    raw = os.environ.get(ROOT_ENV, "").strip()
    if not raw:
        raise HTTPException(status_code=503, detail="No working folder is set")
    try:
        return Path(raw).resolve(strict=True)
    except FileNotFoundError:
        raise HTTPException(status_code=503, detail="The working folder does not exist")


def _parts(rel: str) -> list[str]:
    if not isinstance(rel, str) or "\0" in rel or len(rel) > 4096 or rel.startswith("/") or "\\" in rel:
        raise HTTPException(status_code=400, detail="Not a path inside the working folder")
    parts = [part for part in PurePosixPath(rel).parts if part not in ("", ".")]
    if any(part == ".." for part in parts):
        raise HTTPException(status_code=400, detail="Path cannot contain '..'")
    return parts


def _under(root: Path, real: Path) -> bool:
    return real == root or root in real.parents


def _existing(rel: str) -> tuple[Path, Path]:
    """The real path of an existing entry inside the folder, links resolved, and the folder."""
    root = _root()
    try:
        real = root.joinpath(*_parts(rel)).resolve(strict=True)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Not found")
    if not _under(root, real):
        raise HTTPException(status_code=403, detail="Path outside the working folder")
    return real, root


def _named(rel: str) -> tuple[Path, Path]:
    """An existing entry itself, a link not followed, inside the folder, and the folder."""
    root = _root()
    parts = _parts(rel)
    if not parts:
        return root, root
    try:
        parent = root.joinpath(*parts[:-1]).resolve(strict=True)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Not found")
    path = parent / parts[-1]
    if not _under(root, parent) or not (path.exists() or path.is_symlink()):
        raise HTTPException(status_code=404, detail="Not found")
    return path, root


def _is_git(name: str) -> bool:
    """Whether a name is a repository's own folder, however a disk lets it be written."""
    return bool(_GIT_NAME.match(_GIT_IGNORED.sub("", name)))


def _made_by_tools(folder: str) -> bool:
    """Whether a folder holds what a tool installed or cached (packages, caches, hidden folders). An
    app's packages are thousands of files, so a walk leaves them out; opening the folder lists them."""
    return folder.startswith(".") or folder in _TOOL_FOLDERS or _is_git(folder)


def _holds_sent_files(parent: PurePosixPath) -> bool:
    """Whether a folder keeps what people sent, `attachments` or `bots/<bot>/uploads`, or lies in one."""
    # Compared folded: a disk that ignores letter case opens the folder by any spelling.
    names = [part.casefold() for part in parent.parts]
    return names[:1] == ["attachments"] or (names[:1] == ["bots"] and names[2:3] == ["uploads"])


def _kept_name(name: str) -> str:
    """The name a sent file is kept under, `uploadName` of the server: `.txt` behind an instruction file's."""
    folded = unicodedata.normalize("NFKC", name).upper().lower()
    return f"{name}.txt" if _NAME_END.sub("", folded) in _INSTRUCTIONS else name


def _writable(rel: str) -> tuple[Path, Path]:
    """Where a new entry named by `rel` goes: its real parent folder inside the folder, and in one
    that keeps what people sent, a name no Bot reads as its instructions."""
    root = _root()
    parts = _parts(rel)
    if not parts:
        raise HTTPException(status_code=400, detail="The working folder itself cannot be written")
    if any(map(_is_git, parts)) or _REFUSED_NAME.match(parts[-1]):
        raise HTTPException(status_code=403, detail="That name is not allowed")
    try:
        parent = root.joinpath(*parts[:-1]).resolve(strict=True)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="The folder does not exist")
    # A link can lead into a repository's folder under another name.
    if not _under(root, parent) or not parent.is_dir() or any(map(_is_git, parent.relative_to(root).parts)):
        raise HTTPException(status_code=403, detail="Path outside the working folder")
    sent = _holds_sent_files(PurePosixPath(_relative(root, parent)))
    return parent / (_kept_name(parts[-1]) if sent else parts[-1]), root


def _relative(root: Path, path: Path) -> str:
    return path.relative_to(root).as_posix()


def _entry(root: Path, path: Path) -> dict[str, Any]:
    info = path.stat() if path.exists() else path.lstat()
    folder = path.is_dir()
    return {
        "path": _relative(root, path),
        "name": path.name,
        "folder": folder,
        "size": None if folder else info.st_size,
        "mtime": info.st_mtime,
    }


def _free_name(target: Path) -> Path:
    """`target`, or `name (2).ext` and onwards when something already has its name."""
    if not target.exists() and not target.is_symlink():
        return target
    stem, suffix = target.stem, target.suffix
    for n in range(2, 10_000):
        candidate = target.with_name(f"{stem} ({n}){suffix}")
        if not candidate.exists() and not candidate.is_symlink():
            return candidate
    raise HTTPException(status_code=409, detail="No free name")


def _purge(folder: Path, keep_secs: float) -> None:
    cutoff = time.time() - keep_secs
    for item in folder.iterdir():
        try:
            if item.stat().st_mtime < cutoff:
                shutil.rmtree(item) if item.is_dir() else item.unlink()
        except OSError:
            continue


# A folder's entries, search, move and the trash.


def _visible(folder: Path, root: Path, stores) -> Iterator[Path]:
    """The entries of a folder a listing shows: none leading out of the working folder or nowhere,
    and none of the credential stores and sensitive names Hermes hides."""
    # Hermes's own check of credential stores and sensitive names; without it nothing is listed.
    from hermes_cli.web_routers.files import _is_local_sensitive_path

    with os.scandir(folder) as scan:
        for item in scan:
            child = folder / item.name
            try:
                target = child.resolve(strict=True)
            except (OSError, RuntimeError):
                continue
            if _under(root, target) and not _is_local_sensitive_path(child, stores, str(target)):
                yield child


@router.get("/files/list")
def list_folder(path: str = "") -> dict:
    """A folder's entries, folders first, without what Hermes's own listing hides.

    Hermes's listing (`/api/files`) refuses a whole folder that holds one link leading out of its
    root, so the server reads such a folder here; the link itself, and one leading nowhere, is left out.
    """
    from hermes_cli.web_routers.files import _local_stores

    real, root = _existing(path)
    if not real.is_dir():
        raise HTTPException(status_code=400, detail="Not a folder")
    entries = [_entry(root, child) for child in _visible(real, root, _local_stores())]
    entries.sort(key=lambda entry: (not entry["folder"], entry["name"].lower()))
    return {"entries": entries}


@router.get("/files/counts")
def counts(path: str = "") -> dict:
    """How many entries each folder directly inside a folder holds, by name, counted as its own
    listing shows them. Hermes's listing carries no such count, and the server asks for all of a
    listing's folders in one call. A folder not readable, or not counted before COUNT_SECONDS ran
    out, is left out."""
    from hermes_cli.web_routers.files import _local_stores

    real, root = _existing(path)
    if not real.is_dir():
        raise HTTPException(status_code=400, detail="Not a folder")
    stores = _local_stores()
    deadline = time.monotonic() + COUNT_SECONDS
    counted: dict[str, int] = {}
    for child in _visible(real, root, stores):
        try:
            if not child.is_dir():
                continue
            items = 0
            for _ in _visible(child.resolve(strict=True), root, stores):
                items += 1
                if time.monotonic() > deadline:
                    return {"counts": counted}
        except (OSError, RuntimeError):
            continue
        counted[child.name] = items
    return {"counts": counted}


def _matching_line(path: Path, words: list[str]) -> Optional[dict[str, Any]]:
    """The first line of a text file that holds every word, or None (also for a binary file)."""
    try:
        with path.open("rb") as handle:
            data = handle.read(CONTENT_FILE_MAX + 1)
    except OSError:
        return None
    if len(data) > CONTENT_FILE_MAX or b"\0" in data[:8192]:
        return None
    for number, line in enumerate(data.decode("utf-8", errors="replace").splitlines(), start=1):
        folded = line.casefold()
        if all(word in folded for word in words):
            return {"line": number, "text": line.strip()[:SNIPPET_MAX]}
    return None


@router.get("/files/search")
def search(q: str, limit: int = SEARCH_LIMIT, inside: bool = False, under: str = "") -> dict:
    """Entries under the folder `under` names whose name holds every word, or with `inside`, text
    files with a line holding every word, each with that line. Links are not followed into file
    contents."""
    words = [word for word in q.casefold().split() if word]
    if not words or len(q) > 200:
        raise HTTPException(status_code=400, detail="Search for a name")
    limit = max(1, min(limit, SEARCH_LIMIT))
    start, root = _existing(under)
    if not start.is_dir():
        raise HTTPException(status_code=400, detail="Not a folder")
    found: list[dict[str, Any]] = []
    scanned = 0
    read = 0
    deadline = time.monotonic() + CONTENT_SECONDS
    truncated = False
    for folder, dirs, files in os.walk(start, followlinks=False):
        dirs[:] = sorted(d for d in dirs if not _made_by_tools(d))
        for name in sorted(files) if inside else sorted(dirs) + sorted(files):
            scanned += 1
            if scanned > SEARCH_SCAN_MAX:
                truncated = True
                break
            if _REFUSED_NAME.match(name):
                continue
            path = Path(folder) / name
            try:
                if inside:
                    if path.is_symlink() or not path.is_file():
                        continue
                    size = path.stat().st_size
                    if size > CONTENT_FILE_MAX:
                        continue
                    read += size
                    if read > CONTENT_SCAN_BYTES or time.monotonic() > deadline:
                        truncated = True
                        break
                    match = _matching_line(path, words)
                    if match is None:
                        continue
                    found.append({**_entry(root, path), "match": match})
                else:
                    if not all(word in name.casefold() for word in words):
                        continue
                    if path.is_symlink() and not _under(root, path.resolve(strict=True)):
                        continue
                    found.append(_entry(root, path))
            except OSError:
                continue
            if len(found) >= limit:
                truncated = True
                break
        if truncated:
            break
    return {"entries": found, "truncated": truncated}


def _extensions(listed: str) -> set[str]:
    return {ext.strip().lower().lstrip(".") for ext in listed.split(",") if ext.strip()}


def _extension(name: str) -> str:
    dot = name.rfind(".")
    return name[dot + 1 :].lower() if dot > 0 else ""


FIND_ORDERS = ("recent", "name", "size")


@router.get("/files/find")
def find(
    under: str = "",
    exts: str = "",
    skip_exts: str = "",
    since: float = 0,
    q: str = "",
    sort: str = "recent",
    limit: int = FIND_LIMIT,
) -> dict:
    """Files anywhere under the folder `under` names, folders left out: with an extension in `exts`
    and none in `skip_exts` (comma lists), changed at or after `since` (epoch seconds), with every
    word of `q` in the name, in `sort` order (newest, by name or largest first), at most `limit`.

    `total` counts every match the walk saw; `truncated` says the walk stopped before its end. Links
    leading out of the folder and the credential stores Hermes hides are left out."""
    from hermes_cli.web_routers.files import _is_local_sensitive_path, _local_stores

    if sort not in FIND_ORDERS:
        raise HTTPException(status_code=400, detail="Sort by recent, name or size")
    if len(q) > 200:
        raise HTTPException(status_code=400, detail="A shorter name")
    words = [word for word in q.casefold().split() if word]
    include, exclude = _extensions(exts), _extensions(skip_exts)
    limit = max(1, min(limit, FIND_LIMIT))
    start, root = _existing(under)
    if not start.is_dir():
        raise HTTPException(status_code=400, detail="Not a folder")
    stores = _local_stores()
    deadline = time.monotonic() + WALK_SECONDS
    state = {"scanned": 0, "total": 0, "truncated": False}

    def matches():
        for folder, dirs, names in os.walk(start, followlinks=False):
            base = Path(folder)
            dirs[:] = [
                d
                for d in dirs
                if not _made_by_tools(d) and not _is_local_sensitive_path(base / d, stores, str(base / d))
            ]
            for name in names:
                state["scanned"] += 1
                if state["scanned"] > SEARCH_SCAN_MAX or time.monotonic() > deadline:
                    state["truncated"] = True
                    return
                ext = _extension(name)
                if _REFUSED_NAME.match(name) or (include and ext not in include) or ext in exclude:
                    continue
                if words and not all(word in name.casefold() for word in words):
                    continue
                path = base / name
                try:
                    real = path.resolve(strict=True) if path.is_symlink() else path
                    if not _under(root, real) or not real.is_file():
                        continue
                    if _is_local_sensitive_path(path, stores, str(real)):
                        continue
                    entry = _entry(root, path)
                except (OSError, RuntimeError):
                    continue
                if since and (entry["mtime"] or 0) < since:
                    continue
                state["total"] += 1
                yield entry

    if sort == "name":
        found = heapq.nsmallest(limit, matches(), key=lambda e: (e["name"].casefold(), e["path"]))
    else:
        field = "mtime" if sort == "recent" else "size"
        found = heapq.nlargest(limit, matches(), key=lambda e: (e[field] or 0, e["path"]))
    return {"entries": found, "total": state["total"], "truncated": state["truncated"]}


class Move(BaseModel):
    source: str = Field(alias="from")
    to: str


@router.post("/files/move")
def move(payload: Move) -> dict:
    source, root = _named(payload.source)
    if source == root:
        raise HTTPException(status_code=400, detail="The working folder itself cannot be moved")
    if _REFUSED_NAME.match(source.name) or any(map(_is_git, source.relative_to(root).parts)):
        raise HTTPException(status_code=403, detail="That file is not moved here")
    target, _ = _writable(payload.to)
    if target == source:
        return {"entry": _entry(root, source)}
    if source.is_dir() and not source.is_symlink() and source in target.parents:
        raise HTTPException(status_code=400, detail="A folder cannot go inside itself")
    if target.exists() or target.is_symlink():
        raise HTTPException(status_code=409, detail="Something already has that name")
    shutil.move(str(source), str(target))
    return {"entry": _entry(root, target)}


class Trashed(BaseModel):
    path: str


@router.post("/files/trash")
def trash(payload: Trashed) -> dict:
    """Moves an entry out of the folder into the trash, kept 30 days, so its delete can be undone."""
    source, root = _named(payload.path)
    if source == root:
        raise HTTPException(status_code=400, detail="The working folder itself cannot be deleted")
    bin_ = _state("trash")
    _purge(bin_, TRASH_KEEP_SECS)
    trash_id = secrets.token_hex(12)
    slot = bin_ / trash_id
    # The entry gets a folder of its own, so a link called meta.json never takes the record's place.
    (slot / "item").mkdir(parents=True)
    rel = _relative(root, source)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    with os.fdopen(os.open(slot / "meta.json", flags, 0o600), "w", encoding="utf-8") as record:
        json.dump({"path": rel}, record)
    shutil.move(str(source), str(slot / "item" / source.name))
    os.utime(slot)
    return {"id": trash_id, "path": rel}


class Restore(BaseModel):
    id: str


@router.post("/files/restore")
def restore(payload: Restore) -> dict:
    """Puts a trashed entry back where it was; a free name beside it when that place is taken."""
    if not _ID.match(payload.id):
        raise HTTPException(status_code=400, detail="Not a trash id")
    slot = _state("trash") / payload.id
    try:
        path = json.loads((slot / "meta.json").read_text(encoding="utf-8"))["path"]
        [item] = (slot / "item").iterdir()
    except (OSError, ValueError, KeyError, TypeError):
        raise HTTPException(status_code=404, detail="Nothing to bring back")
    parts = _parts(path)
    root = _root()
    parent = root
    for part in parts[:-1]:
        parent = parent / part
        if not parent.exists():
            parent.mkdir()
        parent = parent.resolve(strict=True)
        if not _under(root, parent) or not parent.is_dir():
            raise HTTPException(status_code=403, detail="Path outside the working folder")
    target = _free_name(parent / parts[-1])
    shutil.move(str(item), str(target))
    shutil.rmtree(slot, ignore_errors=True)
    return {"entry": _entry(root, target)}


# The resumable upload: the bytes gather beside Hermes's home and reach the folder when complete.


class UploadStart(BaseModel):
    path: str
    size: int = Field(ge=0, le=MAX_UPLOAD_BYTES)


# One finish at a time: the same one asked again waits for the first and answers with its file.
_landing = threading.Lock()


def _upload(upload_id: str, landed: bool = False) -> tuple[dict[str, Any], Path, Path]:
    """What an upload said of itself and where its bytes gather; one that landed is over, except for
    a finish asked again."""
    if not _ID.match(upload_id):
        raise HTTPException(status_code=400, detail="Not an upload id")
    folder = _state("uploads")
    meta_path, part = folder / f"{upload_id}.json", folder / f"{upload_id}.part"
    try:
        meta = json.loads(meta_path.read_text())
    except (FileNotFoundError, ValueError):
        raise HTTPException(status_code=404, detail="No such upload")
    if "landed" in meta and not landed:
        raise HTTPException(status_code=404, detail="No such upload")
    return meta, meta_path, part


def _progress(upload_id: str, meta: dict[str, Any], part: Path) -> dict:
    offset = part.stat().st_size if part.exists() else 0
    return {"id": upload_id, "path": meta["path"], "size": meta["size"], "offset": offset}


@router.post("/files/uploads")
def start_upload(payload: UploadStart) -> dict:
    _writable(payload.path)
    folder = _state("uploads")
    _purge(folder, UPLOAD_KEEP_SECS)
    upload_id = secrets.token_hex(12)
    meta = {"path": payload.path, "size": payload.size, "at": time.time()}
    (folder / f"{upload_id}.part").touch()
    (folder / f"{upload_id}.json").write_text(json.dumps(meta))
    return _progress(upload_id, meta, folder / f"{upload_id}.part")


@router.get("/files/uploads/{upload_id}")
def upload_progress(upload_id: str) -> dict:
    meta, _meta_path, part = _upload(upload_id)
    return _progress(upload_id, meta, part)


@router.put("/files/uploads/{upload_id}")
async def upload_chunk(upload_id: str, offset: int, request: Request) -> dict:
    """Appends the body at `offset`, which must be where the upload stands; 409 says where it does."""
    meta, meta_path, part = _upload(upload_id)
    standing = part.stat().st_size if part.exists() else 0
    if offset != standing:
        raise HTTPException(status_code=409, detail={"offset": standing})
    written = 0
    with part.open("ab") as out:
        try:
            async for chunk in request.stream():
                written += len(chunk)
                if written > MAX_CHUNK_BYTES or standing + written > int(meta["size"]):
                    raise HTTPException(status_code=413, detail="More bytes than the upload holds")
                out.write(chunk)
        except HTTPException:
            out.truncate(standing)
            raise
    os.utime(meta_path)
    return _progress(upload_id, meta, part)


@router.post("/files/uploads/{upload_id}/finish")
def finish_upload(upload_id: str) -> dict:
    """Puts the bytes in the folder. The record stays until it is purged, so a finish whose answer was
    lost can be asked again and leaves no second copy."""
    with _landing:
        meta, meta_path, part = _upload(upload_id, landed=True)
        if "landed" in meta:
            path, root = _named(str(meta["landed"]))
            return {"entry": _entry(root, path)}
        if part.stat().st_size != int(meta["size"]):
            raise HTTPException(status_code=409, detail="The upload is not complete")
        target, root = _writable(str(meta["path"]))
        target = _free_name(target)
        shutil.move(str(part), str(target))
        meta_path.write_text(json.dumps({**meta, "landed": _relative(root, target)}))
        return {"entry": _entry(root, target)}


@router.delete("/files/uploads/{upload_id}")
def cancel_upload(upload_id: str) -> dict:
    _meta, meta_path, part = _upload(upload_id)
    part.unlink(missing_ok=True)
    meta_path.unlink(missing_ok=True)
    return {"ok": True}


# Reads of any size and a file's history.


@router.get("/files/raw")
def raw(path: str) -> FileResponse:
    """A file's bytes with Range, at any size; the caller sets how they are shown."""
    real, _root_ = _existing(path)
    if not real.is_file() or _REFUSED_NAME.match(real.name):
        raise HTTPException(status_code=404, detail="Not a file")
    return FileResponse(str(real), media_type="application/octet-stream", filename=real.name)


def _repository(folder: Path, root: Path) -> Optional[Path]:
    """The folder between `folder` and the working folder whose own `.git` folder holds its history.

    A `.git` that is a link or a file, or one that names another repository's folder, points
    wherever its writer likes, so nothing is read through it.
    """
    for where in (folder, *folder.parents):
        git = where / ".git"
        if git.is_symlink() or git.exists():
            own = git.is_dir() and not git.is_symlink() and not (git / "commondir").exists()
            return where if own else None
        if where == root:
            return None
    return None


def _git(repository: Path, *args: str) -> Optional[str]:
    """A git command's output. Everyone who may write in the folder may have written the repository's
    own configuration, so git runs with every program it could name there switched off."""
    from hermes_cli._subprocess_compat import harden_git_argv, workspace_git

    base = {
        **os.environ,
        "GIT_ALLOW_PROTOCOL": "",
        "GIT_CEILING_DIRECTORIES": str(repository.parent),
        "GIT_OPTIONAL_LOCKS": "0",
    }
    try:
        guarded = workspace_git(repository, base)
        if guarded is None:
            return None
        done = subprocess.run(
            [guarded.git, "--no-pager", "-c", "safe.bareRepository=explicit", *harden_git_argv(args)],
            capture_output=True, text=True, timeout=15, check=False, cwd=repository,
            env=guarded.env, stdin=subprocess.DEVNULL,
        )
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    return done.stdout if done.returncode == 0 else None


@router.get("/files/history")
def history(path: str, limit: int = 30) -> dict:
    """The commits that changed an entry, newest first, when it is in a git repository.

    The nearest repository counts, so a project folder kept in git inside the working folder has its
    history as well as a working folder that is one repository.
    """
    real, root = _existing(path)
    repository = _repository(real if real.is_dir() else real.parent, root)
    if repository is None or _git(repository, "rev-parse", "--is-inside-work-tree") is None:
        return {"repository": False, "commits": []}
    limit = max(1, min(limit, HISTORY_LIMIT))
    follow = ["--follow"] if real.is_file() else []
    name = real.relative_to(repository).as_posix()
    out = _git(repository, "log", f"-n{limit}", *follow, "--format=%H%x1f%at%x1f%an%x1f%s", "--", name)
    commits = []
    for line in (out or "").splitlines():
        fields = line.split("\x1f")
        if len(fields) == 4:
            commits.append(
                {"hash": fields[0], "at": int(fields[1]), "author": fields[2], "subject": fields[3]}
            )
    return {"repository": True, "commits": commits}
