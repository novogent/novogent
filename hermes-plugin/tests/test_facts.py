"""The company facts reach a conversation when they change, and only then."""

import json
import tempfile
import unittest
from pathlib import Path

from registrations import module

company = module("company")
facts = module("facts")
notes = module("notes")
ADA = "b~" + "a" * 32
BORA = "b~" + "b" * 32


class FactsTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.folder = self.root / "novogent"
        self.folder.mkdir()
        before = (company._root, company._profile)
        company._root, company._profile = lambda: self.root, lambda: "ada"

        def put_back():
            company._root, company._profile = before

        self.addCleanup(put_back)

    def write(self, name, text):
        (self.folder / name).write_text(text, encoding="utf-8")

    def turn(self, history, words="Hello"):
        """One turn as Hermes stores it: the words, and what the model was sent beside them."""
        told = facts.tell(conversation_history=history)
        sent = f"{words}\n\n{told['context']}" if told else words
        history.append({"role": "user", "content": words, "api_content": sent})
        return told["context"] if told else None

    def test_each_part_the_server_wrote_is_told_for_the_calling_bot(self):
        history = []
        self.write("workspace.json", json.dumps({"root": "/srv/acme/work", "shared": True, "botIds": {"ada": ADA}}))
        self.write("roles.json", json.dumps({ADA: "You report to Deniz.", BORA: "You report to Ada."}))
        self.write("directory.md", "## Who keeps what\n- Bora: invoices")
        self.write("goals.md", "# Company goals\n- goal-1")
        self.write("card-ratings.json", json.dumps({ADA: "## How people took your cards"}))
        told = self.turn(history)
        order = [f"/bots/{ADA}", "You report to Deniz.", "Who keeps what", "Company goals", "took your cards"]
        self.assertEqual(sorted(order, key=told.index), order)
        self.assertNotIn("You report to Ada.", told)
        self.write("workspace.json", json.dumps({"root": None, "shared": True, "botIds": {"ada": BORA}}))
        changed = self.turn(history)
        self.assertIn("You report to Ada.", changed)
        self.assertNotIn("took your cards", changed)
        self.assertNotIn("/bots/", changed)
        self.write("workspace.json", json.dumps({"root": "/srv/acme/work"}))
        self.write("roles.json", json.dumps({"ada": "Old role"}))
        self.write("card-ratings.json", json.dumps({"ada": "Old cards"}))
        self.assertEqual(
            facts.gather(self.root, "ada"),
            ["## Who keeps what\n- Bora: invoices", "# Company goals\n- goal-1"],
        )

    def test_a_conversation_from_a_messaging_app_is_told_neither_directory_nor_goals(self):
        from gateway.session_context import clear_session_vars, set_session_vars

        self.write("workspace.json", json.dumps({"root": "/srv/acme/work", "botIds": {"ada": ADA}}))
        self.write("roles.json", json.dumps({ADA: "You report to Deniz."}))
        self.write("directory.md", "## Who keeps what\n- Bora: invoices")
        self.write("goals.md", "# Company goals\n- goal-1")
        told = {}
        for platform in ("telegram", "desktop"):
            tokens = set_session_vars(platform=platform)
            try:
                told[platform] = facts.render(self.root, "ada")
            finally:
                clear_session_vars(tokens)
            self.assertIn("You report to Deniz.", told[platform])
        for text in ("invoices", "goal-1"):
            self.assertNotIn(text, told["telegram"])
            self.assertIn(text, told["desktop"])

    def test_facts_are_told_once_and_again_only_when_they_change(self):
        history = []
        self.write("goals.md", "# Company goals\n- old")
        self.assertIn("- old", self.turn(history))
        self.assertIsNone(self.turn(history))
        self.write("goals.md", "# Company goals\n- new")
        self.assertIn("- new", self.turn(history))
        self.assertIsNone(self.turn(history))

    def test_facts_that_went_away_are_taken_back_once(self):
        history = []
        self.assertIsNone(self.turn(history))
        self.write("goals.md", "# Company goals")
        self.turn(history)
        (self.folder / "goals.md").unlink()
        self.assertIn(facts.NOTHING, self.turn(history))
        self.assertIsNone(self.turn(history))

    def test_a_message_with_a_picture_holds_the_note_in_its_parts(self):
        self.write("goals.md", "# Company goals")
        told = facts.tell(conversation_history=[])["context"]
        parts = [{"type": "text", "text": "Look"}, {"type": "image_url"}, {"type": "text", "text": told}]
        self.assertIsNone(facts.tell(conversation_history=[{"role": "user", "content": parts}]))

    def test_only_what_the_model_was_sent_as_the_persons_turn_counts(self):
        self.write("goals.md", "# Company goals")
        told = facts.tell(conversation_history=[])["context"]
        quoted = [{"role": "assistant", "content": told}, {"role": "tool", "content": told}]
        self.assertIsNotNone(facts.tell(conversation_history=quoted))

    def test_the_fullest_facts_fit_what_hermes_sends_whole(self):
        self.write("workspace.json", json.dumps({"root": "/srv/" + "w" * 200, "shared": True, "botIds": {"ada": ADA}}))
        self.write("roles.json", json.dumps({ADA: "r" * company.ROLE_MAX_CHARS}))
        self.write("directory.md", "d" * company.DIRECTORY_MAX_CHARS)
        self.write("goals.md", "g" * company.GOALS_MAX_CHARS)
        self.write("card-ratings.json", json.dumps({ADA: "c" * company.CARDS_MAX_CHARS}))
        self.assertEqual(len(facts.gather(self.root, "ada")), 5)
        self.assertLessEqual(len(facts.tell(conversation_history=[])["context"]), notes.NOTE_MAX_CHARS)


if __name__ == "__main__":
    unittest.main()
