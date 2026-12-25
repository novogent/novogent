"""A folder as one zip, and a zip unpacked into a new folder, inside the company's working folder.

The zip is written into the answer as it is made and never lies on the disk. An archive somebody sent
is untrusted: it is unpacked into a hidden folder beside it that takes its name only once every file is
written, and goes away whole on any refusal.
"""

from __future__ import annotations

import importlib.util
import json
import os
import re
import secrets
import shutil
import stat
import time
import zipfile
import zlib
from pathlib import Path, PurePosixPath
from typing import Any, Iterator, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

_spec = importlib.util.spec_from_file_location(
    "novogent_plugin_archive_files", Path(__file__).with_name("files_routes.py")
)
files = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(files)

router = APIRouter()

MAX_FILES = 2_000
MAX_BYTES = 500 * 1024 * 1024
MAX_PICKED = 2_000
# The list of names at an archive's end is read whole, so its size is bound before it is.
MAX_LIST_BYTES = 8 * 1024 * 1024
MAX_FOLDERS = 5_000
WALK_SECONDS = 60
PIECE = 256 * 1024
UNPACKING = ".unpacking-"
UNPACKING_KEEP_SECS = 24 * 3600
PROGRESS_SECONDS = 0.2
# What a computer adds by itself, left out without a word.
_NOISE = frozenset({".ds_store", "thumbs.db", "desktop.ini", "__macosx"})
# Kinds that are compressed already, stored as they are.
_PACKED = frozenset(
    ".7z .aac .avif .docx .gif .gz .heic .jpeg .jpg .m4a .m4v .mov .mp3 .mp4 .ogg .opus .png .pptx "
    ".rar .webm .webp .xlsx .xz .zip".split()
)
_DRIVE = re.compile(r"^[A-Za-z]:")
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


class Refused(Exception):
    """Why an archive is not unpacked: `too-large`, `outside`, `locked`, `broken` or `failed`."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class Picked(BaseModel):
    paths: list[str] = Field(min_length=1, max_length=MAX_PICKED)


class _Gathered:
    """What a download holds: each entry's name in the zip and where it lies, and what stays out."""

    def __init__(self) -> None:
        self.entries: list[tuple[str, Path, bool]] = []
        self.files = 0
        self.bytes = 0
        self.left_out = 0
        self.stopped = False
        self.names: set[str] = set()

    @property
    def too_large(self) -> bool:
        return self.stopped or self.files > MAX_FILES or self.bytes > MAX_BYTES


def _left_out(name: str) -> bool:
    """Hidden entries, a repository's own folder and what a tool installed."""
    return files._made_by_tools(name) or bool(files._REFUSED_NAME.match(name))


def _gather(paths: list[str]) -> tuple[_Gathered, Path]:
    """Everything under the entries picked. One folder gives what it holds, several entries keep
    their own names below the folder they share."""
    from hermes_cli.web_routers.files import _is_local_sensitive_path, _local_stores

    stores = _local_stores()
    found = _Gathered()
    picked = [files._named(path) for path in dict.fromkeys(paths)]
    root = picked[0][1]
    one = picked[0][0] if len(picked) == 1 else None
    base = one if one and one.is_dir() else Path(os.path.commonpath([path.parent for path, _ in picked]))
    deadline = time.monotonic() + WALK_SECONDS

    def add(path: Path) -> None:
        if path.name.lower() in _NOISE:
            return
        try:
            real = path.resolve(strict=True)
            hidden = any(map(_left_out, real.relative_to(root).parts)) if files._under(root, real) else True
            # A link to a folder could lead back above itself, so none is followed.
            if hidden or _left_out(path.name) or (path.is_symlink() and not real.is_file()):
                raise PermissionError
            if _is_local_sensitive_path(path, stores, str(real)):
                raise PermissionError
            name = path.relative_to(base).as_posix()
            # A file picked beside the folder that holds it goes in once.
            if name in found.names:
                return
            found.names.add(name)
            if real.is_dir():
                if path != base:
                    found.entries.append((name, real, True))
                children = sorted(real.iterdir())
            elif real.is_file():
                found.files += 1
                found.bytes += real.stat().st_size
                found.entries.append((name, real, False))
                children = []
            else:
                raise PermissionError
        except (OSError, RuntimeError):
            found.left_out += 1
            return
        for child in children:
            if len(found.entries) > files.SEARCH_SCAN_MAX or time.monotonic() > deadline:
                found.stopped = True
                return
            add(path / child.name)

    if one == root:
        # The working folder itself has no name of its own to check.
        for child in sorted(root.iterdir()):
            add(child)
    else:
        for path, _root in picked:
            add(path)
    return found, root


@router.post("/files/archive/measure")
def measure(payload: Picked) -> dict:
    """How many files and bytes a download would hold and how many entries stay out of it."""
    found, _root = _gather(payload.paths)
    return {
        "files": found.files,
        "bytes": found.bytes,
        "leftOut": found.left_out,
        "tooLarge": found.too_large,
    }


class _Pipe:
    """Where the zip is written: what gathers here goes out before the next piece is read."""

    def __init__(self) -> None:
        self.pieces: list[bytes] = []

    def write(self, data: bytes) -> int:
        self.pieces.append(bytes(data))
        return len(data)

    def flush(self) -> None:
        pass

    def take(self) -> bytes:
        data = b"".join(self.pieces)
        self.pieces.clear()
        return data


def _zipped(entries: list[tuple[str, Path, bool]], root: Path) -> Iterator[bytes]:
    pipe = _Pipe()
    total = 0
    with zipfile.ZipFile(pipe, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, real, folder in entries:
            info = zipfile.ZipInfo.from_file(real, name, strict_timestamps=False)
            if folder:
                archive.writestr(info, b"")
                yield pipe.take()
                continue
            info.compress_type = (
                zipfile.ZIP_STORED if real.suffix.lower() in _PACKED else zipfile.ZIP_DEFLATED
            )
            # A link put in the file's place since the count must not lead anywhere else.
            handle = os.open(real, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0))
            with os.fdopen(handle, "rb") as source, archive.open(info, "w") as out:
                if not files._under(root, real.resolve(strict=True)):
                    raise PermissionError(name)
                while piece := source.read(PIECE):
                    total += len(piece)
                    # The files grew past the limit since they were counted: the download breaks off.
                    if total > MAX_BYTES:
                        raise OSError("The folder grew past what one download holds")
                    out.write(piece)
                    if data := pipe.take():
                        yield data
            yield pipe.take()
    yield pipe.take()


@router.post("/files/archive")
def archive(payload: Picked) -> StreamingResponse:
    """The entries picked as one zip, sent as it is written."""
    found, root = _gather(payload.paths)
    if found.too_large:
        raise HTTPException(status_code=413, detail="More than one download holds")
    return StreamingResponse(_zipped(found.entries, root), media_type="application/zip")


class Unpack(BaseModel):
    path: str
    # Archives that do not say how their names are written are read by the person's language.
    language: str = Field(default="", max_length=20)


def _name_of(info: zipfile.ZipInfo, language: str) -> str:
    """A member's name. Older programs write names in the alphabet of the computer they ran on and
    do not say so; Python then reads them as cp437, which gives the bytes back."""
    name = info.orig_filename
    if not info.flag_bits & 0x800:
        raw = name.encode("cp437", errors="replace")
        for encoding in ("utf-8", "cp857" if language.lower().startswith("tr") else "cp437"):
            try:
                name = raw.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
    return name.replace("\\", "/")


def _is_folder(info: zipfile.ZipInfo) -> bool:
    """Whether a member is a folder; some Windows programs end its name with a backslash."""
    return info.is_dir() or info.orig_filename.endswith("\\")


def _placed(info: zipfile.ZipInfo, language: str) -> Optional[tuple[str, ...]]:
    """Where a member goes below the new folder: None for one left out, nothing for what a computer
    added by itself. A name that leads outside refuses the whole archive."""
    name = _name_of(info, language)
    if "\0" in name or name.startswith("/") or _DRIVE.match(name) or ".." in name.split("/"):
        raise Refused("outside")
    parts = tuple(_CONTROL.sub("_", part) for part in PurePosixPath(name).parts if part != ".")
    if any(part.lower() in _NOISE for part in parts):
        return ()
    kind = stat.S_IFMT(info.external_attr >> 16)
    if kind not in (0, stat.S_IFREG, stat.S_IFDIR) or any(map(_left_out, parts)):
        return None
    return parts


def _members(archive: zipfile.ZipFile, language: str) -> tuple[list[tuple[zipfile.ZipInfo, tuple[str, ...]]], int]:
    """What is unpacked and how many entries stay out, every name checked before anything is written."""
    members, left_out, count, size = [], 0, 0, 0
    for info in archive.infolist():
        parts = _placed(info, language)
        if parts is None:
            left_out += 1
        if not parts:
            continue
        members.append((info, parts))
        if _is_folder(info):
            continue
        if info.flag_bits & 0x1:
            raise Refused("locked")
        # The other methods can blow a few bytes up to any size in one step.
        if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise Refused("broken")
        count += 1
        size += info.file_size
    if count > MAX_FILES or size > MAX_BYTES or len(members) > MAX_FILES + MAX_FOLDERS:
        raise Refused("too-large")
    return members, left_out


def _check_list(archive_path: Path) -> None:
    with archive_path.open("rb") as handle:
        try:
            end = zipfile._EndRecData(handle)
        except (OSError, ValueError):
            end = None
    if not end:
        raise Refused("broken")
    if end[zipfile._ECD_SIZE] > MAX_LIST_BYTES:
        raise Refused("too-large")


def _unpacked(source: Path, staging: Path, language: str) -> Iterator[dict[str, Any]]:
    """Writes the archive's files below `staging`, saying how many are done; the last answer names
    what stayed out."""
    _check_list(source)
    with zipfile.ZipFile(source) as archive:
        members, left_out = _members(archive, language)
        total = sum(1 for info, _parts in members if not _is_folder(info))
        yield {"done": 0, "total": total}
        done = written = 0
        said = time.monotonic()
        for info, parts in members:
            if _is_folder(info):
                staging.joinpath(*parts).mkdir(parents=True, exist_ok=True)
                continue
            folder = staging.joinpath(*parts[:-1])
            folder.mkdir(parents=True, exist_ok=True)
            # Nobody read these names, so none becomes a file a Bot takes its instructions from.
            target = files._free_name(folder / files._kept_name(parts[-1]))
            with archive.open(info) as packed, target.open("xb") as out:
                while piece := packed.read(PIECE):
                    # The size an archive names can be false, so the bytes written count.
                    written += len(piece)
                    if written > MAX_BYTES:
                        raise Refused("too-large")
                    out.write(piece)
            done += 1
            if time.monotonic() - said > PROGRESS_SECONDS:
                said = time.monotonic()
                yield {"done": done, "total": total}
        yield {"done": total, "total": total, "leftOut": left_out}


def _line(said: dict[str, Any]) -> bytes:
    return json.dumps(said).encode() + b"\n"


def _free_folder(target: Path) -> Path:
    """`target`, or `name (2)` and onwards when something already has its name."""
    for n in range(1, 10_000):
        candidate = target if n == 1 else target.with_name(f"{target.name} ({n})")
        if not candidate.exists() and not candidate.is_symlink():
            return candidate
    raise Refused("failed")


def _unpacking(source: Path, target: Path, root: Path, language: str) -> Iterator[bytes]:
    staging = target.parent / f"{UNPACKING}{secrets.token_hex(8)}"
    try:
        staging.mkdir()
        left_out = 0
        for said in _unpacked(source, staging, language):
            left_out = said.pop("leftOut", 0)
            yield _line(said)
        with files._landing:
            landed = _free_folder(target)
            staging.rename(landed)
        yield _line({"entry": files._entry(root, landed), "leftOut": left_out})
    except Refused as refusal:
        yield _line({"refused": refusal.reason})
    except (zipfile.BadZipFile, zlib.error, EOFError, NotImplementedError, RuntimeError, ValueError):
        yield _line({"refused": "broken"})
    except (OSError, HTTPException):
        yield _line({"refused": "failed"})
    finally:
        # Also when the person left halfway and the answer was closed. A folder that landed is gone here.
        shutil.rmtree(staging, ignore_errors=True)


def _sweep(folder: Path) -> None:
    """Removes what an unpacking cut off by a stopped process left beside an archive."""
    for item in folder.glob(f"{UNPACKING}*"):
        try:
            if not item.is_symlink() and item.stat().st_mtime < time.time() - UNPACKING_KEEP_SECS:
                shutil.rmtree(item, ignore_errors=True)
        except OSError:
            continue


@router.post("/files/unpack")
def unpack(payload: Unpack) -> StreamingResponse:
    """Unpacks a zip into a new folder of its name beside it, one JSON line at a time."""
    real, _root = files._existing(payload.path)
    named = PurePosixPath(payload.path)
    if not real.is_file() or named.suffix.lower() != ".zip" or files._REFUSED_NAME.match(real.name):
        raise HTTPException(status_code=404, detail="Not an archive")
    target, root = files._writable((named.parent / (named.stem.strip() or "zip")).as_posix())
    _sweep(target.parent)
    return StreamingResponse(
        _unpacking(real, target, root, payload.language), media_type="application/x-ndjson"
    )
