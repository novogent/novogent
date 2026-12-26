"""A note stands for the whole turn: a summary Hermes makes in the middle of it takes none away."""

import json
import unittest
from unittest import mock

from agent.context_compressor import ContextCompressor
from agent.transports import get_transport
from registrations import module, registrations

notes = module("notes")

TAG = "novogent-test"
TEXT = "Save your files in your own folder."
NOTE = notes.fenced(TAG, TEXT)

# Each way Hermes talks to a provider, with a model it serves there.
PROVIDERS = {
    "chat_completions": "gpt-4o",
    "anthropic_messages": "claude-sonnet-4-5",
    "codex_responses": "gpt-5",
    "bedrock_converse": "anthropic.claude-sonnet-4-5-20250929-v1:0",
}


TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "terminal",
            "description": "Runs a command.",
            "parameters": {"type": "object", "properties": {}},
        },
    }
]


def steps(count, output="done"):
    """A turn's tool calls, each with a long result."""
    rows = []
    for i in range(count):
        call = {"name": "terminal", "arguments": "{}"}
        rows.append(
            {
                "role": "assistant",
                "content": f"step {i}",
                "tool_calls": [{"id": f"call_{i}", "type": "function", "function": call}],
            }
        )
        rows.append({"role": "tool", "tool_call_id": f"call_{i}", "content": output + " word" * 1500})
    return rows


def summarized(rows):
    """The conversation after Hermes's own compressor, with the summary's words made up."""
    compressor = ContextCompressor("gpt-4o", quiet_mode=True, config_context_length=64_000)
    with mock.patch.object(ContextCompressor, "_generate_summary", return_value="SUMMARY"):
        return compressor.compress(rows, current_tokens=60_000, force=True)


def request(api_mode, rows):
    """What Hermes sends the provider for the conversation."""
    sent = [
        {"role": "system", "content": "You are Ada."},
        *(
            {
                **{key: value for key, value in row.items() if key in ("role", "tool_calls", "tool_call_id")},
                "content": row.get("api_content") or row.get("content"),
            }
            for row in rows
        ),
    ]
    # Hermes writes the tool history as plain text in a request that declares no tool.
    return get_transport(api_mode).build_kwargs(PROVIDERS[api_mode], sent, TOOLS)


class NotesTest(unittest.TestCase):
    def setUp(self):
        notes._turns.clear()
        told = notes.due(TAG, TEXT, [], "turn-1")
        self.start = {
            "role": "user",
            "content": "Do the weekly report",
            "api_content": f"Do the weekly report\n\n{told['context']}",
        }

    def test_a_note_a_summary_took_goes_back_into_every_providers_request(self):
        # Last, so it carries what the middleware before it adds to the turn's notes.
        keep = registrations().middleware["llm_request"][-1]
        once = summarized([self.start, *steps(60)])
        rows = summarized([*once, *steps(40)])
        self.assertIsNone(notes.held_version(TAG, rows), "the summary left the note: nothing to test")
        for api_mode in PROVIDERS:
            with self.subTest(api_mode):
                sent = request(api_mode, rows)
                size = len(json.dumps(sent, default=str))
                kept = keep(request=sent, turn_id="turn-1", api_mode=api_mode)["request"]
                said = json.dumps(kept, default=str, ensure_ascii=False)
                self.assertEqual(said.count(TEXT), 1)
                self.assertLess(len(said), size + len(NOTE) + 100)
                self.assertIsNone(keep(request=kept, turn_id="turn-1"), "it is told twice")

    def test_a_request_that_holds_the_note_and_another_turns_request_stay_as_they_are(self):
        self.assertIsNone(notes.keep(request=request("chat_completions", [self.start]), turn_id="turn-1"))
        bare = [{"role": "user", "content": "Do the weekly report"}]
        self.assertIsNone(notes.keep(request=request("chat_completions", bare), turn_id="turn-2"))

    def test_a_note_a_tool_result_quotes_is_not_the_bots_note(self):
        bare = [{"role": "user", "content": "Read that page"}, *steps(1, output=NOTE)]
        for api_mode in PROVIDERS:
            with self.subTest(api_mode):
                self.assertIsNotNone(notes.keep(request=request(api_mode, bare), turn_id="turn-1"))


if __name__ == "__main__":
    unittest.main()
