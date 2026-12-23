"""The transcription route: a recording reaches Hermes's own transcriber in the language of the person
who said it, or in none so the provider hears it, and what is not a recording is refused."""

import base64
import importlib.util
import io
import json
import unittest
import wave
from pathlib import Path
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


def load_voice():
    spec = importlib.util.spec_from_file_location("novogent_voice", PLUGIN_DIR / "voice.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def recording() -> str:
    """A quarter second of 16 kHz silence as a WAV data URL."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(16_000)
        out.writeframes(b"\x00\x00" * 4_000)
    return "data:audio/wav;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


class TranscribeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(load_routes().router, prefix=PREFIX)
        cls.client = TestClient(app)

    def setUp(self):
        import hermes_cli.plugins
        from speech.transcription import transcriber

        self.heard = []
        self.prompts = []

        def local(path, model_name, *, language=None, prompt=None):
            self.heard.append(language)
            self.prompts.append(prompt)
            return {"success": True, "transcript": " toplantı üçte ", "provider": "local"}

        # The Bot's config says nothing; Hermes hands the hook's language to its local transcriber.
        self.config = {"enabled": True, "provider": "local", "language": "", "local": {"model": "base"}}
        config = self.config
        # Loaded apart from the route's own copy, as Hermes loads the plugin.
        hook = load_voice().language
        for target, name, value in (
            (transcriber, "_load_stt_config", lambda: config),
            (transcriber, "_action_provider", lambda _config: "local"),
            (transcriber, "_transcribe_local", local),
            # The plugin's registered hook, as Hermes's plugin manager would call it.
            (hermes_cli.plugins, "has_hook", lambda name: name == "pre_transcription"),
            (hermes_cli.plugins, "invoke_hook", lambda name, **kw: [hook(**kw)]),
        ):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_a_recording_is_heard_in_the_language_of_the_person_who_said_it(self):
        answer = self.client.post(
            f"{PREFIX}/audio/transcribe",
            json={"data_url": recording(), "mime_type": "audio/wav", "language": "tr"},
        )
        self.assertEqual(answer.status_code, 200, answer.text)
        self.assertEqual(answer.json(), {"ok": True, "transcript": "toplantı üçte"})
        self.assertEqual(self.heard, ["tr"])

    def test_without_a_language_the_provider_hears_which_one_it_is(self):
        answer = self.client.post(f"{PREFIX}/audio/transcribe", json={"data_url": recording()})
        self.assertEqual(answer.status_code, 200, answer.text)
        # No override: the transcriber keeps the Bot's empty setting and detects the language.
        self.assertEqual(self.heard, [None])

    def test_the_persons_words_follow_the_bots_own_hint_and_are_not_kept(self):
        self.config["prompt"] = "A company."
        for language, asked in (("tr", "tr"), (None, None)):
            answer = self.client.post(
                f"{PREFIX}/audio/transcribe",
                json={"data_url": recording(), "language": language, "prompt": "Novogent, Bora."},
            )
            self.assertEqual(answer.status_code, 200, answer.text)
            self.assertEqual((self.heard[-1], self.prompts[-1]), (asked, "A company. Novogent, Bora."))
        self.assertEqual(load_voice()._prompts, {})

    def test_the_hook_answers_only_novogent_recordings(self):
        hook = load_voice().language
        self.assertEqual(hook(source="novogent:tr", language=None), {"language": "tr"})
        self.assertIsNone(hook(source="novogent", language=None))
        self.assertIsNone(hook(source="gateway", language="en"))
        self.assertIsNone(hook(source="novogent:Turkish"))

    def test_what_is_not_a_recording_is_refused(self):
        text = "data:text/plain;base64," + base64.b64encode(b"hello").decode("ascii")
        answer = self.client.post(f"{PREFIX}/audio/transcribe", json={"data_url": text})
        self.assertEqual(answer.status_code, 400)
        self.assertEqual(self.heard, [])
        bad = self.client.post(
            f"{PREFIX}/audio/transcribe", json={"data_url": recording(), "language": "Turkish"}
        )
        self.assertEqual(bad.status_code, 422)


class FakeSession:
    def __init__(self, on_partial):
        self.on_partial = on_partial
        self.audio = b""
        self.rate = None
        self.cancelled = False

    def set_input_rate(self, rate):
        self.rate = rate

    def push_audio(self, chunk):
        self.audio += chunk
        self.on_partial("toplantı")

    def finalize(self):
        return {"success": True, "transcript": " toplantı üçte "}

    def cancel(self):
        self.cancelled = True


class ListenTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(load_routes().router, prefix=PREFIX)
        cls.client = TestClient(app)

    def setUp(self):
        import hermes_cli.web_server_chat
        from speech.transcription import streaming, transcriber

        self.opened = []

        def open_session(on_partial=None, stt_config=None, purpose="dictation"):
            self.opened.append((stt_config, purpose))
            self.session = FakeSession(on_partial)
            return self.session if self.live else None

        self.live = True
        config = {"enabled": True, "provider": "openai", "language": "en", "openai": {"language": "en"}}
        for target, name, value in (
            (transcriber, "_load_stt_config", lambda: config),
            (streaming, "open_streaming_session", open_session),
            (hermes_cli.web_server_chat, "_ws_auth_ok", lambda ws, **_: True),
            (hermes_cli.web_server_chat, "_ws_request_is_allowed", lambda ws: True),
        ):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_a_turn_is_heard_live_in_the_language_of_the_person_who_says_it(self):
        with self.client.websocket_connect(f"{PREFIX}/audio/listen?language=tr") as ws:
            ws.send_text(json.dumps({"sample_rate": 16000, "prompt": "Novogent."}))
            ws.send_bytes(b"\x00\x01" * 160)
            self.assertEqual(ws.receive_json(), {"type": "partial", "text": "toplantı"})
            ws.send_text(json.dumps({"eos": True}))
            self.assertEqual(ws.receive_json(), {"type": "final", "transcript": "toplantı üçte"})
        config, purpose = self.opened[0]
        self.assertEqual((config["language"], config["openai"]["language"], purpose), ("tr", "tr", "conversation"))
        self.assertEqual((self.session.rate, config["prompt"]), (16000, "Novogent."))

    def test_a_provider_with_no_live_wire_says_so_at_the_first_frame(self):
        self.live = False
        with self.client.websocket_connect(f"{PREFIX}/audio/listen") as ws:
            ws.send_text(json.dumps({"sample_rate": 16000, "prompt": None}))
            self.assertEqual(ws.receive_json()["type"], "error")
        self.assertEqual(self.opened[0][0]["language"], "")


if __name__ == "__main__":
    unittest.main()
