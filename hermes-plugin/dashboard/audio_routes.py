"""Speech-to-text in the language of the person who is talking.

Hermes's own /api/audio/transcribe and /api/audio/transcribe-stream hear every recording in the one
language the Bot's config names, while the people of a company speak several. `/transcribe` runs
Hermes's own transcription (provider, model, hallucination filter) and labels the recording's
source with the person's language, which the plugin's `pre_transcription` hook (voice.py) hands to
the provider. `/listen` is Hermes's live speech-to-text session with the language put into the
Bot's speech settings for that session.
"""

import asyncio
import base64
import binascii
import contextlib
import copy
import importlib.util
import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

router = APIRouter(prefix="/audio")


def _load_voice():
    # Hermes loads this file by its path, so the plugin's voice module loads the same way.
    path = Path(__file__).resolve().parent.parent / "voice.py"
    spec = importlib.util.spec_from_file_location("novogent_plugin_voice", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


voice = _load_voice()


PROMPT_CHARS = 8000


class Recording(BaseModel):
    # The Bot that hears, in the body: a `?profile=` would send the request to that profile's own
    # plugin host instead of scoping it here.
    profile: Optional[str] = None
    data_url: str = Field(min_length=1)
    mime_type: Optional[str] = Field(default=None, max_length=100)
    # A two- or three-letter code; none leaves it to the provider.
    language: Optional[str] = Field(default=None, pattern=r"^[a-z]{2,3}$")
    # The person's names and terms, as the hint a speech-to-text model reads first.
    prompt: Optional[str] = Field(default=None, max_length=PROMPT_CHARS)


def transcribe_file(path: str, language: Optional[str], prompt: Optional[str] = None) -> dict[str, Any]:
    """Hermes's transcription of one file in `language`, filtered as its own voice mode filters it."""
    from speech.transcription.transcriber import transcribe_audio
    from speech.voice_mode_transcript import is_voice_stop_phrase, is_whisper_hallucination

    with voice.source_for(language, prompt) as source:
        result = transcribe_audio(path, source=source)
    if result.get("success"):
        words = str(result.get("transcript") or "")
        if is_whisper_hallucination(words) and not is_voice_stop_phrase(words):
            return {"success": True, "transcript": ""}
    if result.get("no_speech"):
        return {"success": True, "transcript": ""}
    return result


@router.post("/transcribe")
async def transcribe(recording: Recording) -> dict:
    from hermes_cli.web_routers._common import client_error
    from hermes_cli.web_routers.audio import (
        _MAX_TRANSCRIPTION_UPLOAD_BYTES,
        _audio_extension_for_mime,
        _run_config_scoped,
    )

    header, _, encoded = recording.data_url.strip().partition(",")
    if not header.startswith("data:") or ";base64" not in header or not encoded:
        raise HTTPException(status_code=400, detail="Audio payload must be a base64 data URL")
    mime = (recording.mime_type or header[5:].split(";", 1)[0] or "audio/webm").strip().lower()
    if not mime.split(";", 1)[0].startswith("audio/") and not mime.startswith("video/webm"):
        raise HTTPException(status_code=400, detail="Payload must be an audio recording")
    try:
        audio = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="Audio payload is not valid base64")
    if not audio:
        raise HTTPException(status_code=400, detail="Audio recording is empty")
    if len(audio) > _MAX_TRANSCRIPTION_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Audio recording is too large")

    with tempfile.NamedTemporaryFile(
        prefix="novogent-voice-", suffix=_audio_extension_for_mime(mime), delete=False
    ) as file:
        file.write(audio)
        path = file.name
    try:
        result = await _run_config_scoped(
            recording.profile, lambda: transcribe_file(path, recording.language, recording.prompt)
        )
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass

    if not result.get("success"):
        error = str(result.get("error") or "Transcription failed")
        # Silence on a call is a quiet turn, not a failure.
        if "empty transcript" in error.lower():
            return {"ok": True, "transcript": ""}
        raise HTTPException(status_code=400, detail=client_error(error))
    return {"ok": True, "transcript": str(result.get("transcript") or "").strip()}


LANGUAGE = re.compile(r"^[a-z]{2,3}$")
# Hermes's own rule for a profile name; the scope refuses an unknown one.
PROFILE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")


def heard(words: str) -> str:
    """The final words of a live session, filtered as Hermes's voice mode filters a recording."""
    from speech.voice_mode_transcript import is_voice_stop_phrase, is_whisper_hallucination

    words = words.strip()
    return "" if is_whisper_hallucination(words) and not is_voice_stop_phrase(words) else words


def live_session(language: Optional[str], prompt: Optional[str], on_partial):
    """Hermes's live session for the Bot's speech-to-text, hearing `language` (none: detect it) with
    the person's words after the Bot's own hint."""
    from speech.transcription import transcriber
    from speech.transcription.streaming import open_streaming_session

    config = copy.deepcopy(transcriber._load_stt_config())
    provider = transcriber._get_provider(config)
    if not isinstance(config.get(provider), dict):
        config[provider] = {}
    # Hermes takes the first language set of `stt.<provider>.language` (or `language_code`) and
    # `stt.language`, so every provider section hears this one, or none of them a fixed one.
    for name, section in config.items():
        if isinstance(section, dict) and name != "providers":
            section["language"] = language or ""
            section.pop("language_code", None)
    config["language"] = language or ""
    config["prompt"] = voice.with_words(str(config.get("prompt") or ""), prompt)
    return open_streaming_session(on_partial=on_partial, stt_config=config, purpose="conversation")


@router.websocket("/listen")
async def listen(ws: WebSocket) -> None:
    """One turn of a call heard live: Hermes's transcribe-stream protocol (`{"sample_rate": N}`
    with the person's words as `prompt`, then s16le mono PCM, then `{"eos": true}`; `partial`, `final` or `error` frames back) for the
    Bot `?bot=`, in `?language=` or, without one, in whichever language the provider detects. A
    provider with no live wire answers `error` to the first frame, and the caller sends the recording instead.
    The socket names the Bot apart from Hermes's `?profile=`, which would send it to the Bot's own
    plugin host, where Hermes takes no plugin sockets."""
    from hermes_cli import web_server_chat as gate
    from hermes_cli.web_routers._common import client_error
    from hermes_cli.web_server_profiles import _config_profile_scope

    if not (gate._ws_auth_ok(ws) and gate._ws_request_is_allowed(ws)):
        await ws.close(code=1008)
        return
    bot = (ws.query_params.get("bot") or "").strip() or None
    language = (ws.query_params.get("language") or "").strip() or None
    if (bot and not PROFILE.match(bot)) or (language and not LANGUAGE.match(language)):
        await ws.close(code=1008)
        return
    await ws.accept()

    loop = asyncio.get_running_loop()
    partials: asyncio.Queue = asyncio.Queue()

    def on_partial(text: str) -> None:
        loop.call_soon_threadsafe(partials.put_nowait, text)

    def scoped(fn):
        def run():
            with _config_profile_scope(bot):
                return fn()

        return run

    try:
        first = json.loads(await ws.receive_text())
        rate = int(first.get("sample_rate") or 0)
        prompt = str(first.get("prompt") or "")[:PROMPT_CHARS]
        if not 8000 <= rate <= 48000:
            raise ValueError(f"unsupported sample_rate {rate}")
    except (WebSocketDisconnect, ValueError, TypeError, AttributeError, KeyError, RuntimeError):
        with contextlib.suppress(Exception):
            await ws.close(code=1003)
        return

    session = None
    with contextlib.suppress(Exception):
        session = await loop.run_in_executor(None, scoped(lambda: live_session(language, prompt, on_partial)))
    if session is None:
        with contextlib.suppress(Exception):
            await ws.send_json({"type": "error", "message": "no live speech-to-text"})
            await ws.close()
        return

    async def forward_partials():
        while True:
            await ws.send_json({"type": "partial", "text": await partials.get()})

    forwarder = asyncio.ensure_future(forward_partials())
    ended = False
    try:
        session.set_input_rate(rate)
        while True:
            message = await ws.receive()
            if message.get("type") == "websocket.disconnect":
                break
            if message.get("bytes"):
                session.push_audio(message["bytes"])
            elif message.get("text") and json.loads(message["text"]).get("eos"):
                ended = True
                break
    except (WebSocketDisconnect, ValueError, RuntimeError):
        pass
    if not ended:
        session.cancel()
        forwarder.cancel()
        return
    result = await loop.run_in_executor(None, scoped(session.finalize))
    await asyncio.sleep(0)
    forwarder.cancel()
    with contextlib.suppress(Exception):
        if result.get("success"):
            await ws.send_json({"type": "final", "transcript": heard(str(result.get("transcript") or ""))})
        else:
            message = client_error(result.get("error") or "transcription failed")
            await ws.send_json({"type": "error", "message": message})
        await ws.close()
