"""An app's question runs on its Bot's own model with nothing but the question, and says what it used."""

import unittest
from types import SimpleNamespace
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from test_memory_model import PREFIX, Failing, load_routes


class Answering:
    def __init__(self, content):
        self.content, self.calls = content, []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        message = SimpleNamespace(content=self.content, tool_calls=None)
        return SimpleNamespace(
            choices=[SimpleNamespace(index=0, message=message, finish_reason="stop")],
            model="m",
            usage=SimpleNamespace(input_tokens=50, output_tokens=8),
        )


class AppModelTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(load_routes().router, prefix=PREFIX)
        cls.client = TestClient(app)

    def ask(self, completions, **question):
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions), base_url="https://x")
        config = {"model": {"provider": "openrouter", "default": "m"}}
        with mock.patch("agent.auxiliary_client.resolve_provider_client", return_value=(client, "m")) as resolve, \
                mock.patch("hermes_cli.config.load_config_readonly", return_value=config):
            answer = self.client.post(f"{PREFIX}/app-model/ask", json={"title": "Notes", **question})
        return answer, resolve

    def test_a_question_runs_on_the_bots_own_model_without_tools(self):
        completions = Answering('{"mood": "good"}')
        answer, resolve = self.ask(completions, prompt="How is it?", answer_schema={"type": "object"})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(resolve.call_args.args, ("openrouter", "m"))
        body = answer.json()
        self.assertEqual((body["text"], body["service"], body["model"]), ('{"mood": "good"}', "openrouter", "m"))
        self.assertEqual((body["usage"]["input_tokens"], body["usage"]["output_tokens"]), (50, 8))
        sent = completions.calls[0]
        self.assertNotIn("tools", sent)
        self.assertEqual(sent["timeout"], 90.0)
        self.assertEqual(sent["messages"][-1], {"role": "user", "content": "How is it?"})

    def test_a_service_that_fails_is_refused_with_its_status(self):
        answer, _ = self.ask(Failing(), prompt="Hi")
        self.assertEqual(answer.status_code, 429)

    def test_a_bot_that_is_gone_is_an_answer_and_no_crash(self):
        gone = mock.AsyncMock(side_effect=FileNotFoundError("no such profile"))
        with mock.patch("hermes_cli.web_routers._common.config_scoped_to_thread", gone):
            answer = self.client.post(f"{PREFIX}/app-model/ask", json={"title": "Notes", "prompt": "Hi"})
        self.assertEqual(answer.status_code, 400)


if __name__ == "__main__":
    unittest.main()
