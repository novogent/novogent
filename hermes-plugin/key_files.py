"""Keys a Bot made itself, handed to a Novogent action without passing through the conversation.

A Bot that makes a key with code (in a service's page, with its API or its command) writes it to a
file in this folder of its own profile. ``run_novogent_action`` takes the file's name, this module
reads the value and the server puts it into the action. The model, the transcript and memory see the
name alone. Only this folder is read, so a name can never point at another file of the computer.
"""

import os
import re
import stat
import time
from pathlib import Path

FOLDER = "keys-for-novogent"
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,99}")
MAX_BYTES = 8192
# A key nobody handed over within a day was left behind.
KEPT_S = 24 * 60 * 60


class KeyFileError(Exception):
    """A key file that cannot be used, in words for the Bot that never repeat its content."""


def folder(home: Path) -> Path:
    """The profile's own folder for keys, readable by this user alone, without files left behind."""
    path = home / FOLDER
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.is_symlink():
        raise KeyFileError(f"{path} is a link, so no key is read from it.")
    path.chmod(0o700)
    for each in path.iterdir():
        try:
            if time.time() - each.lstat().st_mtime > KEPT_S:
                each.unlink()
        except OSError:
            continue
    return path


def _read(path: Path) -> str:
    # O_NOFOLLOW refuses a link, and O_NONBLOCK keeps a pipe from holding the call.
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    try:
        handle = os.open(path, flags)
    except OSError:
        raise KeyFileError(
            f"There is no key file {path}. Write the key there with the code that makes it. When your "
            "commands run in a container or on another machine, ask with request_secret instead."
        ) from None
    with os.fdopen(handle, "rb") as file:
        found = os.fstat(file.fileno())
        if not stat.S_ISREG(found.st_mode) or found.st_size > MAX_BYTES:
            raise KeyFileError(f"{path} is not a file with one key in it.")
        try:
            value = file.read(MAX_BYTES + 1).decode("utf-8").strip()
        except UnicodeDecodeError:
            raise KeyFileError(f"{path} is not text.") from None
    if not value:
        raise KeyFileError(f"{path} is empty.")
    return value


def read(home: Path, files: object) -> tuple[dict[str, str], list[Path]]:
    """The values by the field each fills, with the files they came from."""
    if not isinstance(files, dict) or not files:
        raise KeyFileError("key_files names each secret field with the name of its file.")
    place = folder(home)
    values, paths = {}, []
    for field, name in files.items():
        if not isinstance(name, str) or not NAME.fullmatch(name):
            raise KeyFileError(f"key_files takes the name of a file in {place}, without a folder.")
        values[str(field)] = _read(place / name)
        paths.append(place / name)
    return values, paths


def forget(paths: list[Path]) -> None:
    for path in paths:
        path.unlink(missing_ok=True)
