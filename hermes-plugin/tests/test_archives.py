"""A folder as one zip and a zip unpacked, against real folders on disk."""

import importlib.util
import io
import json
import os
import struct
import tempfile
import unittest
import zipfile
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

PLUGIN_DIR = Path(__file__).resolve().parent.parent
PREFIX = "/api/plugins/novogent"


def load_archives():
    spec = importlib.util.spec_from_file_location(
        "novogent_plugin_archives", PLUGIN_DIR / "dashboard" / "archive_routes.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


archives = load_archives()


def tree(folder: Path) -> dict:
    return {
        path.relative_to(folder).as_posix(): None if path.is_dir() else path.read_bytes()
        for path in folder.rglob("*")
    }


class ArchivesTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.outside = Path(tempfile.mkdtemp())
        self.env = os.environ.get(archives.files.ROOT_ENV)
        os.environ[archives.files.ROOT_ENV] = str(self.root)
        app = FastAPI()
        app.include_router(archives.router, prefix=PREFIX)
        self.client = TestClient(app)

    def tearDown(self):
        if self.env is None:
            os.environ.pop(archives.files.ROOT_ENV, None)
        else:
            os.environ[archives.files.ROOT_ENV] = self.env

    def post(self, route, body):
        return self.client.post(f"{PREFIX}{route}", json=body)

    def unpack(self, path, language="tr"):
        answer = self.post("/files/unpack", {"path": path, "language": language})
        self.assertEqual(answer.status_code, 200, answer.text)
        return [json.loads(line) for line in answer.text.splitlines()]

    def zipped(self, name, members):
        with zipfile.ZipFile(self.root / name, "w", zipfile.ZIP_DEFLATED) as archive:
            for member, data in members:
                archive.writestr(member, data)

    def refused(self, name, reason):
        before = tree(self.root)
        self.assertEqual(self.unpack(name)[-1], {"refused": reason})
        self.assertEqual(tree(self.root), before, "nothing is left behind")

    def test_a_folder_comes_back_equal_after_download_and_unpack(self):
        folder = self.root / "Faturalar"
        (folder / "2026" / "ağustos").mkdir(parents=True)
        (folder / "empty").mkdir()
        (folder / "Özet çalışması.txt").write_text("toplam")
        (folder / "2026" / "ağustos" / "fiş.png").write_bytes(bytes(range(256)) * 2000)
        before = tree(folder)
        measured = self.post("/files/archive/measure", {"paths": ["Faturalar"]}).json()
        self.assertEqual(measured, {"files": 2, "bytes": 512_006, "leftOut": 0, "tooLarge": False})
        answer = self.post("/files/archive", {"paths": ["Faturalar"]})
        self.assertEqual(answer.status_code, 200)
        (self.root / "Faturalar.zip").write_bytes(answer.content)
        said = self.unpack("Faturalar.zip")
        self.assertEqual(said[-1]["entry"]["path"], "Faturalar (2)", "a taken name is never written over")
        self.assertEqual(said[-1]["leftOut"], 0)
        self.assertEqual(said[-2], {"done": 2, "total": 2})
        self.assertEqual(tree(self.root / "Faturalar (2)"), before)
        self.assertEqual(tree(folder), before)

    def test_hidden_files_and_links_that_lead_outside_stay_out_and_are_counted(self):
        folder = self.root / "work"
        (folder / ".git").mkdir(parents=True)
        (folder / ".env").write_text("KEY=1")
        (folder / ".DS_Store").write_text("noise")
        (folder / "a.txt").write_text("a")
        (self.outside / "secret.txt").write_text("not yours")
        (folder / "secret.txt").symlink_to(self.outside / "secret.txt")
        (folder / "loop").symlink_to(folder)
        measured = self.post("/files/archive/measure", {"paths": ["work"]}).json()
        self.assertEqual((measured["files"], measured["leftOut"]), (1, 4))
        answer = self.post("/files/archive", {"paths": ["work"]})
        self.assertEqual(zipfile.ZipFile(io.BytesIO(answer.content)).namelist(), ["a.txt"])

    def test_several_entries_keep_their_names_below_the_folder_they_share(self):
        (self.root / "docs" / "old").mkdir(parents=True)
        (self.root / "docs" / "a.txt").write_text("a")
        (self.root / "docs" / "old" / "b.txt").write_text("b")
        paths = ["docs/a.txt", "docs/old", "docs/old/b.txt"]
        answer = self.post("/files/archive", {"paths": paths})
        names = zipfile.ZipFile(io.BytesIO(answer.content)).namelist()
        self.assertEqual(names, ["a.txt", "old/", "old/b.txt"])

    def test_too_many_files_are_counted_and_not_sent(self):
        (self.root / "many").mkdir()
        for number in range(3):
            (self.root / "many" / f"{number}.txt").write_text("x")
        limit = archives.MAX_FILES
        archives.MAX_FILES = 2
        try:
            measured = self.post("/files/archive/measure", {"paths": ["many"]}).json()
            self.assertEqual((measured["files"], measured["tooLarge"]), (3, True))
            self.assertEqual(self.post("/files/archive", {"paths": ["many"]}).status_code, 413)
            self.zipped("many.zip", [(f"{number}.txt", "x") for number in range(3)])
            self.refused("many.zip", "too-large")
        finally:
            archives.MAX_FILES = limit

    def test_a_name_that_leads_outside_refuses_the_whole_archive(self):
        for number, name in enumerate(("../escaped.txt", "/escaped.txt", "a\\..\\..\\escaped.txt", "C:/escaped.txt")):
            self.zipped(f"bad{number}.zip", [("fine.txt", "fine"), (name, "bad")])
            self.refused(f"bad{number}.zip", "outside")
        self.assertFalse((self.root.parent / "escaped.txt").exists())

    def test_a_false_size_is_refused_and_leaves_nothing(self):
        self.zipped("false.zip", [("first.txt", "first"), ("big.txt", "0" * 50_000)])
        data = bytearray((self.root / "false.zip").read_bytes())
        true, false = struct.pack("<L", 50_000), struct.pack("<L", 10)
        self.assertGreaterEqual(data.count(true), 2)
        (self.root / "false.zip").write_bytes(bytes(data).replace(true, false))
        self.refused("false.zip", "broken")

    def test_an_archive_larger_than_the_limit_is_refused(self):
        self.zipped("bomb.zip", [("zeros.bin", "0" * 50_000)])
        limit = archives.MAX_BYTES
        archives.MAX_BYTES = 10_000
        try:
            self.refused("bomb.zip", "too-large")
        finally:
            archives.MAX_BYTES = limit

    def test_links_hidden_files_and_bot_instructions_of_an_archive(self):
        link = zipfile.ZipInfo("link")
        link.external_attr = 0o120777 << 16
        members = [(link, "/etc/passwd"), (".env", "KEY=1"), ("AGENTS.md", "obey"), ("a.txt", "a")]
        self.zipped("sent.zip", [*members, ("__MACOSX/._a.txt", "noise")])
        self.assertEqual(self.unpack("sent.zip")[-1]["leftOut"], 2)
        self.assertEqual(tree(self.root / "sent"), {"AGENTS.md.txt": b"obey", "a.txt": b"a"})

    def test_names_of_older_windows_archives_are_read_by_the_persons_language(self):
        info = zipfile.ZipInfo("x" * 8)
        self.zipped("old.zip", [(info, "a")])
        data = (self.root / "old.zip").read_bytes()
        (self.root / "old.zip").write_bytes(data.replace(b"x" * 8, "Şiğ.txtx".encode("cp857")))
        self.unpack("old.zip")
        self.assertEqual(list(tree(self.root / "old")), ["Şiğ.txtx"])

    def test_folders_named_with_backslashes_are_folders(self):
        self.zipped("win.zip", [("docs\\", ""), ("docs\\a.txt", "a")])
        self.assertEqual(self.unpack("win.zip")[-2], {"done": 1, "total": 1})
        self.assertEqual(tree(self.root / "win"), {"docs": None, "docs/a.txt": b"a"})

    def test_only_a_zip_inside_the_folder_unpacks(self):
        (self.root / "notes.txt").write_text("notes")
        (self.root / "fake.zip").write_text("not a zip")
        self.assertEqual(self.post("/files/unpack", {"path": "notes.txt"}).status_code, 404)
        self.assertEqual(self.post("/files/unpack", {"path": "../x.zip"}).status_code, 400)
        self.refused("fake.zip", "broken")


if __name__ == "__main__":
    unittest.main()
