"""The memory model routes: a call reaches the provider Hermes resolves, comes back OpenAI-shaped with
its usage, and a provider Hermes has no sign-in for, or one that fails, is refused plainly."""

import importlib.util
import json
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

PLUGIN_DIR = Path(__file__).resolve().parent.parent
PREFIX = "/api/plugins/novogent"


def load_routes():
    spec = importlib.util.spec_from_file_location(
        "novogent_plugin_api", PLUGIN_DIR / "dashboard" / "plugin_api.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Completions:
    """A Responses-adapted client's answer: namespaces, a tool call with no id, Codex-shaped usage."""

    def __init__(self):
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        call = SimpleNamespace(function=SimpleNamespace(name="save", arguments='{"fact":"x"}'))
        message = SimpleNamespace(content='```json\n{"facts": []}\n```', tool_calls=[call])
        usage = SimpleNamespace(input_tokens=120, output_tokens=30)
        return SimpleNamespace(
            choices=[SimpleNamespace(index=0, message=message, finish_reason=None)],
            model="gpt-test",
            usage=usage,
        )


class Failing:
    def create(self, **kwargs):
        error = RuntimeError("upstream said no")
        error.status_code = 429
        raise error


class Refusing:
    """A provider that refuses one kind of call with a 400 naming why, and answers the rest."""

    def __init__(self, refuses, message):
        self.refuses, self.message, self.calls = refuses, message, []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.refuses(kwargs):
            error = RuntimeError(f"Error code: 400 - {self.message}")
            error.status_code = 400
            raise error
        message = SimpleNamespace(content='{"facts": []}', tool_calls=None)
        return SimpleNamespace(
            choices=[SimpleNamespace(index=0, message=message, finish_reason="stop")],
            model="m",
            usage=SimpleNamespace(input_tokens=10, output_tokens=2),
        )


def structured_call(provider):
    return {
        "provider": provider,
        "model": "m",
        "request": {
            "messages": [{"role": "user", "content": "hi"}],
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "Facts", "schema": {"type": "object"}},
            },
        },
    }


class MemoryModelTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(load_routes().router, prefix=PREFIX)
        cls.client = TestClient(app)

    def resolving(self, client):
        return mock.patch(
            "agent.auxiliary_client.resolve_provider_client", return_value=(client, "gpt-test")
        )

    def test_a_chat_call_reaches_the_provider_and_comes_back_openai_shaped(self):
        completions = Completions()
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions), base_url="https://x")
        with self.resolving(client):
            answer = self.client.post(
                f"{PREFIX}/memory-model/chat",
                json={
                    "provider": "openai-codex",
                    "model": "gpt-test",
                    "request": {
                        "model": "ignored",
                        "messages": [{"role": "user", "content": "hi"}],
                        "response_format": {
                            "type": "json_schema",
                            "json_schema": {"name": "Facts", "schema": {"type": "object"}},
                        },
                        "reasoning_effort": "low",
                        "user": "dropped",
                    },
                },
            )
        self.assertEqual(answer.status_code, 200)
        sent = completions.calls[0]
        self.assertEqual(sent["model"], "gpt-test")
        self.assertEqual(sent["extra_body"], {"reasoning": {"effort": "low"}})
        self.assertNotIn("user", sent)
        # A Responses-only provider drops the output format, so the schema rides in the prompt too.
        self.assertEqual(sent["messages"][0]["role"], "system")
        self.assertIn('{"type": "object"}', sent["messages"][0]["content"])
        body = answer.json()
        completion = body["completion"]
        self.assertEqual(completion["object"], "chat.completion")
        choice = completion["choices"][0]
        self.assertEqual(choice["finish_reason"], "tool_calls")
        self.assertEqual(choice["message"]["role"], "assistant")
        self.assertEqual(choice["message"]["content"], '{"facts": []}')
        self.assertEqual(choice["message"]["tool_calls"][0]["type"], "function")
        self.assertTrue(choice["message"]["tool_calls"][0]["id"])
        self.assertEqual(completion["usage"]["prompt_tokens"], 120)
        self.assertEqual(body["usage"]["output_tokens"], 30)

    def test_the_terms_of_an_apps_data_reach_the_service_that_applies_them(self):
        def sent(data_use):
            completions = Completions()
            client = SimpleNamespace(chat=SimpleNamespace(completions=completions), base_url="https://x")
            with self.resolving(client):
                load_routes()._load("memory_model").complete(
                    "nous", "m", {"messages": [{"role": "user", "content": "hi"}]}, data_use=data_use)
            return completions.calls[0].get("extra_body", {}).get("provider")

        self.assertEqual(sent(frozenset({"zero_retention"})), {"data_collection": "deny", "zdr": True})
        self.assertIsNone(sent(frozenset()))

    def test_a_provider_without_a_sign_in_or_one_that_fails_is_refused(self):
        with mock.patch("agent.auxiliary_client.resolve_provider_client", return_value=(None, None)):
            missing = self.client.post(
                f"{PREFIX}/memory-model/embeddings",
                json={"provider": "openrouter", "model": "m", "input": ["a"]},
            )
        self.assertEqual(missing.status_code, 409)
        client = SimpleNamespace(chat=SimpleNamespace(completions=Failing()), base_url="https://x")
        with self.resolving(client):
            failed = self.client.post(
                f"{PREFIX}/memory-model/chat",
                json={
                    "provider": "openrouter",
                    "model": "m",
                    "request": {"messages": [{"role": "user", "content": "hi"}]},
                },
            )
        self.assertEqual(failed.status_code, 429)
        self.assertNotIn("upstream said no", failed.text)

    def test_a_provider_that_refuses_the_output_format_answers_without_it_from_then_on(self):
        from agent import auxiliary_structured_output

        completions = Refusing(
            lambda kwargs: "response_format" in kwargs, "This response_format type is unavailable now"
        )
        client = SimpleNamespace(
            chat=SimpleNamespace(completions=completions), base_url="https://format-test/v1"
        )
        try:
            with self.resolving(client):
                first = self.client.post(f"{PREFIX}/memory-model/chat", json=structured_call("deepseek-test"))
                second = self.client.post(f"{PREFIX}/memory-model/chat", json=structured_call("deepseek-test"))
        finally:
            auxiliary_structured_output._REJECTED_ROUTES.clear()
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.json()["completion"]["choices"][0]["message"]["content"], '{"facts": []}')
        # Refused once, asked again without the format; the next call leaves it out from the start.
        self.assertEqual(["response_format" in call for call in completions.calls], [True, False, False])
        self.assertIn('{"type": "object"}', completions.calls[1]["messages"][0]["content"])

    def test_the_output_cap_goes_under_the_field_hermes_sends_to_the_model(self):
        completions = Refusing(
            lambda kwargs: "max_completion_tokens" in kwargs,
            "Unsupported parameter: max_completion_tokens",
        )
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions), base_url="https://x")
        resolving = mock.patch(
            "agent.auxiliary_client.resolve_provider_client",
            side_effect=lambda provider, model=None: (client, model),
        )

        def capped(model):
            return {
                "provider": "opencode-go",
                "model": model,
                "request": {
                    "messages": [{"role": "user", "content": "hi"}],
                    "max_completion_tokens": 500,
                },
            }

        with resolving, self.assertLogs(level="WARNING") as logs:
            deepseek = self.client.post(f"{PREFIX}/memory-model/chat", json=capped("deepseek-test"))
            gpt = self.client.post(f"{PREFIX}/memory-model/chat", json=capped("gpt-5.4"))
        self.assertEqual(deepseek.status_code, 200)
        self.assertEqual(completions.calls[0].get("max_tokens"), 500)
        self.assertNotIn("max_completion_tokens", completions.calls[0])
        # A model that takes only max_completion_tokens keeps it; a refusal names the field.
        self.assertEqual(gpt.status_code, 400)
        self.assertEqual(completions.calls[1].get("max_completion_tokens"), 500)
        self.assertIn("names max_completion_tokens", "\n".join(logs.output))

    def test_a_refusal_about_anything_else_is_not_asked_again_and_logged_without_its_words(self):
        completions = Refusing(lambda kwargs: True, "You have exceeded your usage limit for the period")
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions), base_url="https://x")
        with self.resolving(client), self.assertLogs(level="WARNING") as logs:
            refused = self.client.post(f"{PREFIX}/memory-model/chat", json=structured_call("limited"))
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(len(completions.calls), 1)
        logged = "\n".join(logs.output)
        self.assertIn("refused usage limit", logged)
        self.assertNotIn("exceeded", logged)


if __name__ == "__main__":
    unittest.main()


class EmbeddingCatalogTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.routes = load_routes()
        app = FastAPI()
        app.include_router(cls.routes.router, prefix=PREFIX)
        cls.client = TestClient(app)

    def setUp(self):
        route = next(r for r in self.routes.router.routes if r.path.endswith("/embedding-models"))
        route.endpoint.__globals__["_catalogs"].clear()

    def models(self, provider):
        return self.client.get(f"{PREFIX}/memory-model/embedding-models", params={"provider": provider})

    def resolving(self, client):
        return mock.patch("agent.auxiliary_client.resolve_provider_client", return_value=(client, "m"))

    def test_openrouter_lists_its_embedding_models_with_a_price_per_million(self):
        listed = {"data": [
            {"id": "qwen/qwen3-embedding-8b", "name": "Qwen3 Embedding 8B",
             "pricing": {"prompt": "0.00000001"}, "context_length": 40960},
            {"name": "no id"},
        ]}

        class Answer:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self, *args):
                return json.dumps(listed).encode()

        embedding = SimpleNamespace(embeddings=SimpleNamespace(create=lambda **kwargs: None))
        with self.resolving(embedding), mock.patch("urllib.request.urlopen", return_value=Answer()) as opened:
            answer = self.models("openrouter")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json(), {"embeds": True, "models": [
            {"id": "qwen/qwen3-embedding-8b", "name": "Qwen3 Embedding 8B", "price": 0.01, "context": 40960},
        ]})
        self.assertTrue(opened.call_args.args[0].endswith("/embeddings/models"))

    def test_a_plan_hermes_adapts_to_another_api_makes_no_embeddings(self):
        plan = SimpleNamespace(chat=SimpleNamespace())
        with self.resolving(plan), mock.patch("urllib.request.urlopen") as opened:
            answer = self.models("openai-codex")
        self.assertEqual(answer.json(), {"embeds": False, "models": []})
        opened.assert_not_called()

    def test_an_unreadable_catalog_is_refused_and_a_bad_provider_id_never_reaches_it(self):
        embedding = SimpleNamespace(embeddings=SimpleNamespace(create=lambda **kwargs: None))
        with self.resolving(embedding), mock.patch("urllib.request.urlopen", side_effect=OSError("offline")):
            answer = self.models("openrouter")
        self.assertEqual(answer.status_code, 502)
        self.assertNotIn("offline", answer.text)
        self.assertEqual(self.models("../x").status_code, 400)
