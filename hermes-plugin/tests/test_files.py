"""The working folder's file routes against real folders on disk."""

import importlib.util
import os
import re
import shutil
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

PLUGIN_DIR = Path(__file__).resolve().parent.parent
PREFIX = "/api/plugins/novogent"


def load_files():
    spec = importlib.util.spec_from_file_location(
        "novogent_plugin_files", PLUGIN_DIR / "dashboard" / "files_routes.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


files = load_files()


class FilesTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.home = Path(tempfile.mkdtemp())
        self.outside = Path(tempfile.mkdtemp())
        files._home = lambda: self.home
        self.env = os.environ.get(files.ROOT_ENV)
        os.environ[files.ROOT_ENV] = str(self.root)
        app = FastAPI()
        app.include_router(files.router, prefix=PREFIX)
        self.client = TestClient(app)
        (self.root / "docs").mkdir()
        (self.root / "docs" / "Plan.md").write_text("# Plan\n")
        (self.root / "Report 2026.csv").write_text("a,b\n1,2\n")
        (self.outside / "secret.txt").write_text("not yours")

    def tearDown(self):
        if self.env is None:
            os.environ.pop(files.ROOT_ENV, None)
        else:
            os.environ[files.ROOT_ENV] = self.env

    def get(self, route, **params):
        return self.client.get(f"{PREFIX}{route}", params=params)

    def post(self, route, body):
        return self.client.post(f"{PREFIX}{route}", json=body)

    def test_nothing_outside_the_folder_is_reachable(self):
        (self.root / "link-out").symlink_to(self.outside)
        (self.root / "file-out").symlink_to(self.outside / "secret.txt")
        for path in ("../" + self.outside.name + "/secret.txt", "/etc/passwd", "docs/../../x", "a\\b"):
            self.assertIn(self.get("/files/raw", path=path).status_code, (400, 403, 404), path)
        self.assertEqual(self.get("/files/raw", path="file-out").status_code, 403)
        self.assertEqual(self.get("/files/raw", path="link-out/secret.txt").status_code, 403)
        moved = self.post("/files/move", {"from": "docs/Plan.md", "to": "link-out/Plan.md"})
        self.assertEqual(moved.status_code, 403)
        self.assertTrue((self.root / "docs" / "Plan.md").exists())
        found = self.get("/files/search", q="secret").json()
        self.assertEqual(found["entries"], [])

    def test_no_working_folder_means_no_files(self):
        os.environ.pop(files.ROOT_ENV)
        self.assertEqual(self.get("/files/search", q="plan").status_code, 503)

    def test_search_finds_names_with_every_word_in_any_case(self):
        found = self.get("/files/search", q="report 2026").json()
        self.assertEqual([entry["path"] for entry in found["entries"]], ["Report 2026.csv"])
        self.assertEqual(self.get("/files/search", q="PLAN").json()["entries"][0]["path"], "docs/Plan.md")

    def test_search_inside_finds_the_line_that_holds_every_word(self):
        (self.root / "docs" / "notes.txt").write_text("first line\nThe Budget for March\n")
        (self.root / "blob.bin").write_bytes(b"budget march\0\0")
        (self.root / "link-out").symlink_to(self.outside)
        found = self.get("/files/search", q="march budget", inside="true").json()
        self.assertEqual(
            [(entry["path"], entry["match"]) for entry in found["entries"]],
            [("docs/notes.txt", {"line": 2, "text": "The Budget for March"})],
        )
        self.assertEqual(self.get("/files/search", q="not yours", inside="true").json()["entries"], [])

    def test_search_keeps_to_the_folder_it_is_given(self):
        (self.root / "bots" / "ada").mkdir(parents=True)
        (self.root / "bots" / "ada" / "plan-ada.md").write_text("ada")
        found = self.get("/files/search", q="plan", under="bots/ada").json()
        self.assertEqual([entry["path"] for entry in found["entries"]], ["bots/ada/plan-ada.md"])

    def test_walks_leave_out_what_tools_installed_and_a_listing_shows_it(self):
        for folder in ("app/node_modules/plan", "app/.cache", "app/src"):
            (self.root / folder).mkdir(parents=True)
            (self.root / folder / "plan.js").write_text("export {}")
        found = self.get("/files/find", under="app").json()
        self.assertEqual([entry["path"] for entry in found["entries"]], ["app/src/plan.js"])
        searched = self.get("/files/search", q="plan", under="app").json()
        self.assertEqual([entry["path"] for entry in searched["entries"]], ["app/src/plan.js"])
        listed = self.get("/files/list", path="app/node_modules/plan").json()
        self.assertEqual([entry["name"] for entry in listed["entries"]], ["plan.js"])

    def test_find_lists_every_file_under_a_folder_filtered_and_sorted(self):
        ada = self.root / "bots" / "ada"
        (ada / "q3").mkdir(parents=True)
        for name, size, age in (
            ("q3/revenue.pdf", 30, 300),
            ("q3/chart.png", 10, 100),
            ("notes.md", 20, 200),
            ("old.pdf", 40, 90_000),
        ):
            path = ada / name
            path.write_bytes(b"x" * size)
            stamp = time.time() - age
            os.utime(path, (stamp, stamp))
        (ada / ".env").write_text("SECRET=1")
        (ada / "out.pdf").symlink_to(self.outside / "secret.txt")

        def paths(**params):
            return [entry["path"] for entry in self.get("/files/find", **params).json()["entries"]]

        self.assertEqual(
            paths(under="bots/ada"),
            ["bots/ada/q3/chart.png", "bots/ada/notes.md", "bots/ada/q3/revenue.pdf", "bots/ada/old.pdf"],
        )
        self.assertEqual(paths(under="bots/ada", exts="pdf", sort="name"), ["bots/ada/old.pdf", "bots/ada/q3/revenue.pdf"])
        self.assertEqual(paths(under="bots/ada", skip_exts="pdf,png", sort="size"), ["bots/ada/notes.md"])
        self.assertEqual(paths(under="bots/ada", since=time.time() - 3600, exts="pdf"), ["bots/ada/q3/revenue.pdf"])
        self.assertEqual(paths(under="bots/ada", q="REV"), ["bots/ada/q3/revenue.pdf"])
        cut = self.get("/files/find", under="bots/ada", limit=2).json()
        self.assertEqual((len(cut["entries"]), cut["total"], cut["truncated"]), (2, 4, False))
        self.assertEqual(self.get("/files/find", under="bots/nobody").status_code, 404)
        self.assertEqual(self.get("/files/find", under="../x").status_code, 400)
        self.assertEqual(self.get("/files/find", sort="colour").status_code, 400)

    def test_move_and_rename_inside_the_folder(self):
        renamed = self.post("/files/move", {"from": "docs/Plan.md", "to": "docs/Roadmap.md"})
        self.assertEqual(renamed.json()["entry"]["path"], "docs/Roadmap.md")
        moved = self.post("/files/move", {"from": "docs", "to": "notes"})
        self.assertEqual(moved.json()["entry"]["folder"], True)
        self.assertTrue((self.root / "notes" / "Roadmap.md").exists())
        taken = self.post("/files/move", {"from": "Report 2026.csv", "to": "notes"})
        self.assertEqual(taken.status_code, 409)
        inside = self.post("/files/move", {"from": "notes", "to": "notes/deeper"})
        self.assertEqual(inside.status_code, 400)
        self.assertEqual(self.post("/files/move", {"from": "Report 2026.csv", "to": ".env"}).status_code, 403)

    def test_a_file_people_sent_never_carries_a_name_bots_read_as_instructions(self):
        sent = ("attachments", "attachments/web", "bots/b1/uploads")
        for folder in (*sent, "bots/b1/site"):
            (self.root / folder).mkdir(parents=True)
        for folder, name, kept in (
            (sent[0], "AGENTS.md", "AGENTS.md.txt"), (sent[1], "Claude.md. ", "Claude.md. .txt"),
            (sent[2], ".hermes.md", ".hermes.md.txt"), (sent[2], "notes.md", "notes.md"),
            ("bots/b1/site", "AGENTS.md", "AGENTS.md"), ("docs", "AGENTS.md", "AGENTS.md"),
        ):
            started = self.post("/files/uploads", {"path": f"{folder}/{name}", "size": 0}).json()
            done = self.post(f"/files/uploads/{started['id']}/finish", {}).json()
            self.assertEqual(done["entry"]["path"], f"{folder}/{kept}")
        moved = self.post("/files/move", {"from": "docs/AGENTS.md", "to": "attachments/web/AGENTS.md"})
        self.assertEqual(moved.json()["entry"]["path"], "attachments/web/AGENTS.md.txt")

    def test_the_instruction_names_are_the_servers_and_cover_hermes_own(self):
        from agent.subdirectory_hints import _HINT_FILENAMES

        source = (PLUGIN_DIR.parent / "packages/api/src/files/upload-names.ts").read_text(encoding="utf-8")
        listed = re.search(r"INSTRUCTIONS = new Set\(\[(.*?)\]\)", source, re.S).group(1)
        self.assertEqual(files._INSTRUCTIONS, set(re.findall(r'"([^"]+)"', listed)))
        self.assertLessEqual({name.lower() for name in _HINT_FILENAMES}, files._INSTRUCTIONS)

    def test_a_deleted_entry_comes_back_where_it_was(self):
        trashed = self.post("/files/trash", {"path": "docs"}).json()
        self.assertFalse((self.root / "docs").exists())
        restored = self.post("/files/restore", {"id": trashed["id"]}).json()
        self.assertEqual(restored["entry"]["path"], "docs")
        self.assertEqual((self.root / "docs" / "Plan.md").read_text(), "# Plan\n")
        self.assertEqual(self.post("/files/restore", {"id": trashed["id"]}).status_code, 404)

    def test_a_restore_into_a_taken_place_takes_a_free_name(self):
        trashed = self.post("/files/trash", {"path": "docs/Plan.md"}).json()
        (self.root / "docs" / "Plan.md").write_text("new")
        restored = self.post("/files/restore", {"id": trashed["id"]}).json()
        self.assertEqual(restored["entry"]["path"], "docs/Plan (2).md")

    def test_an_upload_resumes_where_it_stopped_and_lands_in_its_folder(self):
        body = os.urandom(3 * 1024 * 1024 + 7)
        started = self.post("/files/uploads", {"path": "docs/big.bin", "size": len(body)}).json()
        upload = started["id"]
        first = self.client.put(f"{PREFIX}/files/uploads/{upload}", params={"offset": 0}, content=body[:1_000_000])
        self.assertEqual(first.json()["offset"], 1_000_000)
        # The connection dropped; the client asks where it stands and sends the rest from there.
        wrong = self.client.put(f"{PREFIX}/files/uploads/{upload}", params={"offset": 0}, content=body[:10])
        self.assertEqual(wrong.status_code, 409)
        standing = self.get(f"/files/uploads/{upload}").json()["offset"]
        self.assertEqual(standing, 1_000_000)
        early = self.post(f"/files/uploads/{upload}/finish", {})
        self.assertEqual(early.status_code, 409)
        rest = self.client.put(f"{PREFIX}/files/uploads/{upload}", params={"offset": standing}, content=body[standing:])
        self.assertEqual(rest.json()["offset"], len(body))
        done = self.post(f"/files/uploads/{upload}/finish", {}).json()
        self.assertEqual(done["entry"], {**done["entry"], "path": "docs/big.bin", "size": len(body)})
        self.assertEqual((self.root / "docs" / "big.bin").read_bytes(), body)
        self.assertEqual(self.get(f"/files/uploads/{upload}").status_code, 404)
        # The answer was lost and the client gives up, then asks again: the same file, once.
        self.assertEqual(self.client.delete(f"{PREFIX}/files/uploads/{upload}").status_code, 404)
        self.assertEqual(self.post(f"/files/uploads/{upload}/finish", {}).json(), done)
        self.assertFalse((self.root / "docs" / "big (2).bin").exists())

    def test_an_upload_holds_no_more_than_it_said_and_never_over_the_cap(self):
        started = self.post("/files/uploads", {"path": "x.bin", "size": 4}).json()
        over = self.client.put(f"{PREFIX}/files/uploads/{started['id']}", params={"offset": 0}, content=b"12345")
        self.assertEqual(over.status_code, 413)
        self.assertEqual(self.get(f"/files/uploads/{started['id']}").json()["offset"], 0)
        too_big = self.post("/files/uploads", {"path": "y.bin", "size": files.MAX_UPLOAD_BYTES + 1})
        self.assertEqual(too_big.status_code, 422)
        self.assertEqual(self.post("/files/uploads", {"path": "../y.bin", "size": 1}).status_code, 400)

    def test_a_cancelled_upload_leaves_nothing(self):
        started = self.post("/files/uploads", {"path": "z.bin", "size": 2}).json()
        self.assertEqual(self.client.delete(f"{PREFIX}/files/uploads/{started['id']}").status_code, 200)
        self.assertEqual(list((self.home / "novogent" / "uploads").iterdir()), [])
        self.assertFalse((self.root / "z.bin").exists())

    def test_reads_serve_any_size_with_range(self):
        whole = self.get("/files/raw", path="Report 2026.csv")
        self.assertEqual(whole.content, b"a,b\n1,2\n")
        part = self.client.get(f"{PREFIX}/files/raw", params={"path": "Report 2026.csv"}, headers={"Range": "bytes=0-2"})
        self.assertEqual(part.status_code, 206)
        self.assertEqual(part.content, b"a,b")

    def test_list_leaves_out_links_leading_out_of_the_folder(self):
        outside = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, outside, True)
        (outside / "secret.txt").write_text("outside\n")
        (self.root / "docs" / "out.txt").symlink_to(outside / "secret.txt")
        (self.root / "docs" / "gone.txt").symlink_to(self.root / "nothing.txt")
        (self.root / "docs" / "in.md").symlink_to(self.root / "docs" / "Plan.md")
        (self.root / "docs" / ".env").write_text("TOKEN=x\n")
        names = [entry["name"] for entry in self.get("/files/list", path="docs").json()["entries"]]
        self.assertIn("Plan.md", names)
        self.assertIn("in.md", names)
        self.assertNotIn("out.txt", names)
        self.assertNotIn("gone.txt", names)
        self.assertNotIn(".env", names)
        self.assertEqual(self.client.get(f"{PREFIX}/files/list", params={"path": "docs/out.txt"}).status_code, 403)

    def test_counts_give_each_folder_its_items_as_its_listing_shows_them(self):
        outside = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, outside, True)
        (self.root / "docs" / "drafts").mkdir()
        (self.root / "docs" / "out.txt").symlink_to(outside)
        (self.root / "docs" / ".env").write_text("TOKEN=x\n")
        (self.root / "empty").mkdir()
        self.assertEqual(self.get("/files/counts").json(), {"counts": {"docs": 2, "empty": 0}})
        self.assertEqual(self.get("/files/counts", path="docs").json(), {"counts": {"drafts": 0}})
        self.assertEqual(self.get("/files/counts", path="Report 2026.csv").status_code, 400)

    def test_history_lists_a_files_commits_in_a_repository(self):
        self.assertEqual(self.get("/files/history", path="docs/Plan.md").json(), {"repository": False, "commits": []})
        git = ["git", "-C", str(self.root), "-c", "user.name=Ada", "-c", "user.email=ada@example.invalid"]
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        subprocess.run([*git, "add", "docs/Plan.md"], check=True)
        subprocess.run([*git, "commit", "-qm", "Write the plan"], check=True)
        answer = self.get("/files/history", path="docs/Plan.md").json()
        self.assertTrue(answer["repository"])
        self.assertEqual([commit["subject"] for commit in answer["commits"]], ["Write the plan"])
        self.assertEqual(answer["commits"][0]["author"], "Ada")

    def test_history_reads_a_project_folder_kept_in_its_own_repository(self):
        project = self.root / "docs"
        git = ["git", "-C", str(project), "-c", "user.name=Ada", "-c", "user.email=ada@example.invalid"]
        subprocess.run(["git", "init", "-q", str(project)], check=True)
        subprocess.run([*git, "add", "Plan.md"], check=True)
        subprocess.run([*git, "commit", "-qm", "Write the plan"], check=True)
        answer = self.get("/files/history", path="docs/Plan.md").json()
        self.assertTrue(answer["repository"])
        self.assertEqual([commit["subject"] for commit in answer["commits"]], ["Write the plan"])
        self.assertFalse(self.get("/files/history", path="Report 2026.csv").json()["repository"])

    def repository(self, name):
        """A repository with one signed-looking commit whose configuration names a program for every
        step a read of its history could run one in, and the file that program leaves behind."""
        project = self.root / name
        project.mkdir()
        (project / "Plan.md").write_text("# Plan\n")
        marker = self.home / f"ran-{name}"
        program = project / "run.sh"
        program.write_text(f"#!/bin/sh\ntouch '{marker}'\n")
        program.chmod(0o755)
        git = ["git", "-C", str(project), "-c", "user.name=Ada", "-c", "user.email=ada@example.invalid"]
        subprocess.run(["git", "init", "-q", str(project)], check=True)
        subprocess.run([*git, "add", "Plan.md"], check=True)
        subprocess.run([*git, "commit", "-qm", "Write the plan"], check=True)
        raw = subprocess.run([*git, "cat-file", "commit", "HEAD"], check=True, capture_output=True, text=True).stdout
        head, _, body = raw.partition("\n\n")
        signature = "gpgsig -----BEGIN PGP SIGNATURE-----\n \n AA==\n -----END PGP SIGNATURE-----"
        signed = subprocess.run(
            [*git, "hash-object", "-t", "commit", "-w", "--stdin"],
            input=f"{head}\n{signature}\n\n{body}", check=True, capture_output=True, text=True,
        ).stdout.strip()
        subprocess.run([*git, "update-ref", "HEAD", signed], check=True)
        for key, value in (
            ("log.showSignature", "true"), ("gpg.program", str(program)), ("core.fsmonitor", str(program)),
            ("core.pager", str(program)), ("diff.external", str(program)), ("diff.evil.textconv", str(program)),
            ("filter.evil.clean", str(program)), ("credential.helper", f"!{program}"),
            ("protocol.file.allow", "always"), ("protocol.ext.allow", "always"),
        ):
            subprocess.run([*git, "config", key, value], check=True)
        (project / ".gitattributes").write_text("* diff=evil filter=evil\n")
        return project, program, marker

    def test_a_repositorys_own_configuration_runs_nothing(self):
        project, _program, marker = self.repository("signed")
        subprocess.run(["git", "-C", str(project), "log", "-n1"], capture_output=True, check=False)
        self.assertTrue(marker.exists(), "git itself runs what this configuration names")
        marker.unlink()
        answer = self.get("/files/history", path="signed/Plan.md").json()
        self.assertEqual([commit["subject"] for commit in answer["commits"]], ["Write the plan"])
        self.assertFalse(marker.exists())

    def test_a_missing_object_is_not_fetched_with_the_repositorys_program(self):
        project, program, marker = self.repository("partial")
        config = ["git", "-C", str(project), "config"]
        for key, value in (
            ("core.repositoryformatversion", "1"), ("extensions.partialClone", "origin"),
            ("remote.origin.url", str(project)), ("remote.origin.promisor", "true"),
            ("remote.origin.uploadpack", str(program)),
        ):
            subprocess.run([*config, key, value], check=True)
        tree = subprocess.run(
            ["git", "-C", str(project), "-c", "log.showSignature=false", "rev-parse", "HEAD^{tree}"],
            check=True, capture_output=True, text=True,
        ).stdout.strip()
        (project / ".git" / "objects" / tree[:2] / tree[2:]).unlink()
        marker.unlink(missing_ok=True)
        self.assertEqual(self.get("/files/history", path="partial/Plan.md").json()["commits"], [])
        self.assertFalse(marker.exists())

    def test_only_a_git_folder_of_the_working_folder_itself_is_a_repository(self):
        project, _program, marker = self.repository("moved")
        for layout in ("bare", "file", "link", "common"):
            marker.unlink(missing_ok=True)
            place = self.root / layout
            if layout == "bare":
                shutil.copytree(project / ".git", place)
                (place / "Plan.md").write_text("# Plan\n")
                with (place / "config").open("a") as config:
                    config.write(f"[core]\n\tbare = false\n\tworktree = {place}\n")
            else:
                place.mkdir()
                (place / "Plan.md").write_text("# Plan\n")
                if layout == "file":
                    (place / ".git").write_text(f"gitdir: {project / '.git'}\n")
                elif layout == "link":
                    (place / ".git").symlink_to(project / ".git")
                else:
                    shutil.copytree(project / ".git", place / ".git")
                    (place / ".git" / "commondir").write_text(str(project / ".git"))
            answer = self.get("/files/history", path=f"{layout}/Plan.md").json()
            self.assertEqual(answer, {"repository": False, "commits": []}, layout)
            self.assertFalse(marker.exists(), layout)

    def test_no_spelling_of_a_repositorys_folder_is_written_moved_or_searched(self):
        (self.root / "docs" / ".git").mkdir()
        (self.root / "docs" / ".git" / "config").write_text("[core]\n")
        (self.root / "way-in").symlink_to(self.root / "docs" / ".git")
        for name in (".GIT", ".git ", ".git.", "git~1", ".g\u200cit"):
            for path in (f"docs/{name}", f"docs/{name}/config"):
                moved = self.post("/files/move", {"from": "Report 2026.csv", "to": path})
                self.assertEqual(moved.status_code, 403, path)
                self.assertEqual(self.post("/files/uploads", {"path": path, "size": 1}).status_code, 403, path)
        self.assertEqual(self.post("/files/uploads", {"path": "way-in/hooks", "size": 1}).status_code, 403)
        for source in ("docs/.git", "docs/.git/config", "way-in/config"):
            self.assertEqual(self.post("/files/move", {"from": source, "to": "taken"}).status_code, 403, source)
        self.assertEqual(self.get("/files/search", q="config").json()["entries"], [])
        kept = self.post("/files/move", {"from": "Report 2026.csv", "to": "docs/.gitignore"})
        self.assertEqual(kept.status_code, 200)

    def test_an_entry_named_like_the_trashs_record_comes_back_and_writes_nowhere(self):
        target = self.outside / "secret.txt"
        (self.root / "link").mkdir()
        (self.root / "link" / "meta.json").symlink_to(target)
        (self.root / "folder").mkdir()
        (self.root / "folder" / "meta.json").mkdir()
        (self.root / "file").mkdir()
        (self.root / "file" / "meta.json").write_text('{"path": "docs/elsewhere"}')
        for kind in ("link", "folder", "file"):
            trashed = self.post("/files/trash", {"path": f"{kind}/meta.json"}).json()
            self.assertEqual(target.read_text(), "not yours")
            self.assertEqual(trashed["path"], f"{kind}/meta.json")
            restored = self.post("/files/restore", {"id": trashed["id"]})
            self.assertEqual(restored.status_code, 200, kind)
        self.assertTrue((self.root / "link" / "meta.json").is_symlink())
        self.assertTrue((self.root / "folder" / "meta.json").is_dir())
        self.assertEqual((self.root / "file" / "meta.json").read_text(), '{"path": "docs/elsewhere"}')


if __name__ == "__main__":
    unittest.main()
