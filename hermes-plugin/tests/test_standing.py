"""What a session's instructions no longer hold reaches its next turn, and nothing is told twice."""

import tempfile
import unittest
from pathlib import Path

from agent.skill_commands import build_auto_load_prompt
from registrations import module

company = module("company")
notes = module("notes")
standing = module("standing")
style = module("style")


def loaded(name):
    return f'[IMPORTANT: The "{name}" skill is auto-loaded via config (skills.auto_load). Treat it so.]'


class StandingTest(unittest.TestCase):
    def setUp(self):
        self.style = {"tone": "warm"}
        self.policy = "## Operating policy\n\nSpend up to 100."
        self.always = []
        self.child = False
        self.prompt = self.built()
        before = (standing.stored_prompt, standing.always_used, company.policy_section, company.conduct_section)
        standing.stored_prompt = lambda _session: self.prompt
        standing.always_used = lambda _loaded: self.always
        company.policy_section = lambda _info: self.policy
        company.conduct_section = lambda _info: "## How you work\n\nFinish the work."
        self.tell = standing.telling(lambda: self.style, lambda: self.child)

        def put_back():
            (
                standing.stored_prompt,
                standing.always_used,
                company.policy_section,
                company.conduct_section,
            ) = before

        self.addCleanup(put_back)

    def built(self):
        """A system prompt as Hermes builds it from what stands now."""
        return "\n\n".join(
            [
                "You are Ada.",
                *map(loaded, self.always),
                style.render(self.style),
                "## How you work\n\nFinish the work.",
                self.policy,
            ]
        )

    def turn(self, history):
        told = self.tell(session_id="s1", conversation_history=history)
        sent = f"Hello\n\n{told['context']}" if told else "Hello"
        history.append({"role": "user", "content": "Hello", "api_content": sent})
        return told["context"] if told else None

    def test_an_up_to_date_prompt_is_told_nothing(self):
        self.assertIsNone(self.turn([]))

    def test_a_changed_way_of_answering_is_told_once(self):
        history = []
        self.turn(history)
        self.style = {"tone": "direct", "rules": "Close with ledger."}
        told = self.turn(history)
        self.assertIn("Close with ledger.", told)
        self.assertNotIn("Spend up to 100.", told, "what stands is not repeated")
        self.assertIsNone(self.turn(history))

    def test_going_back_to_what_the_prompt_says_is_told_over_the_note(self):
        history = []
        was, self.policy = self.policy, "## Operating policy\n\nSpend up to 500."
        self.assertIn("500", self.turn(history))
        self.policy = was
        self.assertIn("100", self.turn(history))
        self.assertIsNone(self.turn(history))

    def test_skills_always_in_use_are_named_when_hermes_did_not_load_them(self):
        history = []
        self.always = ["invoices"]
        self.assertIn("invoices. Load each with skill_view", self.turn(history))
        self.assertIsNone(self.turn(history))
        self.prompt = self.built()
        self.always = []
        told = self.turn(history)
        self.assertIn("no longer part of your instructions: invoices", told)

    def test_the_mark_is_the_one_hermes_opens_a_loaded_skill_with(self):
        home = Path(tempfile.mkdtemp())
        folder = home / "skills" / "invoices"
        folder.mkdir(parents=True)
        (folder / "SKILL.md").write_text(
            "---\nname: invoices\ndescription: Use when an invoice comes in.\n---\n\nCheck the sum.\n",
            encoding="utf-8",
        )
        prompt, _names, missing = build_auto_load_prompt(
            user_config={"skills": {"auto_load": ["invoices"]}}, home_override=home
        )
        self.assertEqual(missing, [])
        self.always = ["invoices"]
        self.assertEqual(standing.skills_note(prompt), "")

    def test_a_helper_and_an_unreadable_store_are_told_nothing(self):
        self.style = {"tone": "direct"}
        self.child = True
        self.assertIsNone(self.turn([]))
        self.child = False

        def broken(_session):
            raise OSError("no store")

        standing.stored_prompt = broken
        self.assertIsNone(self.turn([]))

    def test_everything_changed_at_once_fits_one_note_context(self):
        sections = (
            (standing.STYLE_TAG, "x" * style.MAX_CHARS),
            (standing.CONDUCT_TAG, "y" * company.CONDUCT_MAX_CHARS),
            (standing.POLICY_TAG, "z" * company.POLICY_MAX_CHARS),
        )
        self.always = [f"skill-number-{n}" for n in range(20)]
        skills = standing.skills_note("")
        self.assertLessEqual(len(standing.due("other", sections, skills, [])), notes.NOTE_MAX_CHARS)


if __name__ == "__main__":
    unittest.main()
