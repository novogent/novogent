"""Novogent's guide stands in every session: in its prompt as Hermes loads it, or told as a note."""

import re
import tempfile
import unittest
from pathlib import Path

from agent.skill_commands import build_auto_load_prompt
from registrations import module, registrations

guide = module("guide")
notes = module("notes")
standing = module("standing")


class GuideTest(unittest.TestCase):
    def setUp(self):
        self.child = False
        self.prompt = "You are Ada."
        before = standing.stored_prompt
        standing.stored_prompt = lambda _session: self.prompt
        self.addCleanup(lambda: setattr(standing, "stored_prompt", before))
        self.tell = guide.telling(lambda: self.child)

    def turn(self, history):
        told = self.tell(session_id="s1", conversation_history=history)
        sent = f"Hello\n\n{told['context']}" if told else "Hello"
        history.append({"role": "user", "content": "Hello", "api_content": sent})
        return told["context"] if told else None

    def test_a_prompt_hermes_loaded_the_guide_into_is_told_nothing(self):
        # Through Hermes's own loader, so a change in how it writes a skill into the prompt, which
        # would have every session read the guide twice, fails here.
        home = Path(tempfile.mkdtemp())
        folder = home / "skills" / "guide"
        folder.mkdir(parents=True)
        (folder / "SKILL.md").write_text(guide.SKILL_MD.read_text(encoding="utf-8"), encoding="utf-8")
        self.prompt, _names, missing = build_auto_load_prompt(
            user_config={"skills": {"auto_load": ["guide"]}}, home_override=home
        )
        self.assertEqual(missing, [])
        self.assertIsNone(self.turn([]))

    def test_a_session_without_it_is_told_once_and_a_helper_never(self):
        history = []
        told = self.turn(history)
        self.assertIn("# Working in Novogent", told)
        around = len(told) - len(guide.read()[1])
        self.assertLessEqual(around + guide.TEXT_MAX_CHARS, notes.NOTE_MAX_CHARS)
        self.assertLessEqual(len(told), notes.NOTE_MAX_CHARS)
        self.assertIsNone(self.turn(history))
        self.child = True
        self.assertIsNone(self.turn([]))

    def test_the_guide_is_not_named_among_the_skills_a_bot_must_load_itself(self):
        before = standing.always_used
        standing.always_used = lambda _loaded: [guide.QUALIFIED, "invoices"]
        self.addCleanup(lambda: setattr(standing, "always_used", before))
        told = standing.skills_note("")
        self.assertIn("invoices", told)
        self.assertNotIn(guide.QUALIFIED, told)

    def test_every_tool_the_guide_names_is_one_a_bot_has(self):
        tools = set(registrations().tools)
        hermes = {"skill_view", "skill_manage", "message_agent", "kanban_complete", "delegate_task", "kanban_block"}
        hermes |= {"browser_vault", "session_search", "cronjob_manage", "video_analyze", "vision_analyze"}
        hermes |= {"manage_connections"}
        # The memory provider's, which a Bot has while the company's memory is on.
        memory = {f"memory_{verb}" for verb in ("ask", "forget", "save", "search", "share", "update")}
        inputs = {
            "for_owner", "from_now_on", "file_path", "answer_style", "enter_code", "key_files", "hand_over",
            "done_when", "checked_by",
        }
        # What skill_view and find_novogent_action return, Hermes's own function an app's server part
        # reads a key with, and the kind of a card blocked for a person.
        named_not_tools = {"skill_dir", "key_folder", "get_env_value_prefer_dotenv", "needs_input"}
        folder = guide.SKILL_MD.parent
        for path in (guide.SKILL_MD, *sorted((folder / "references").glob("*.md"))):
            with self.subTest(path.name):
                text = path.read_text(encoding="utf-8")
                named = set(re.findall(r"`([a-z]+(?:_[a-z]+)+)`", text))
                self.assertEqual(
                    sorted(named - tools - hermes - memory - inputs - named_not_tools), []
                )

    def test_only_one_page_says_when_to_ask_for_a_yes(self):
        """A page that made Bots wait on its own terms had them ask twice for what was asked for."""
        folder = guide.SKILL_MD.parent
        self.assertIn("### When you need a yes", (folder / "references/request.md").read_text("utf-8"))
        waits = re.compile(r"wait for (?:the|their|a|an) (?:\w+'s )?(?:yes|approval|go-ahead)|stop and wait", re.I)
        for path in (guide.SKILL_MD, *sorted((folder / "references").glob("*.md"))):
            for line in path.read_text(encoding="utf-8").splitlines():
                if waits.search(line) and "your idea" not in line and "your own idea" not in line:
                    self.fail(f"{path.name} makes a Bot wait for a yes on its own terms: {line[:160]}")


if __name__ == "__main__":
    unittest.main()
