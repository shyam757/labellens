"""The local voice route handles quiet clips, silence and invalid input."""

import io
import wave
from threading import Event
from types import SimpleNamespace

import faster_whisper
import numpy as np
import pytest
from fastapi.testclient import TestClient
from faster_whisper import utils as whisper_utils

from app.core.config import Settings
from app.main import create_app
from app.services import voice


def wav_bytes(samples):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        output.writeframes(samples.astype("<i2").tobytes())
    return buffer.getvalue()


@pytest.fixture
def client():
    return TestClient(create_app(Settings(repository_backend="json")))


def post(client, clip, content_type="audio/wav", *, mode=None):
    return client.post(
        "/api/voice/transcribe", headers={"Content-Type": content_type}, content=clip,
        params={"mode": mode} if mode else None,
    )


def test_quiet_audio_is_normalized_and_uncertain_words_are_preserved(client, monkeypatch):
    raw = wav_bytes(64 * np.sin(np.arange(16000) * 0.13))

    def recognize(samples, **settings):
        assert 0.03 < np.max(np.abs(samples)) < 1
        assert settings["word_timestamps"]
        assert "zinc oxide" in settings["hotwords"]
        return iter([SimpleNamespace(
            text="Shea butter. Next, parfum.",
            words=[SimpleNamespace(word=" parfum", probability=0.5)],
        )]), None

    monkeypatch.setattr(voice, "_get_model", lambda _: SimpleNamespace(transcribe=recognize))
    assert post(client, raw).json() == {
        "transcript": "Shea butter. Next, parfum.", "uncertain_words": ["parfum"],
        "quiet_audio": True,
    }


def test_silence_does_not_invoke_the_model(client, monkeypatch):
    monkeypatch.setattr(voice, "_get_model", lambda _: pytest.fail("Model called for silence"))
    result = post(client, wav_bytes(np.zeros(16000))).json()
    assert result == {"transcript": "", "uncertain_words": [], "quiet_audio": True}


def test_voice_route_rejects_invalid_format_and_oversized_clip(client, monkeypatch):
    monkeypatch.setattr(voice, "_get_model", lambda _: pytest.fail("Model called on invalid input"))
    assert post(client, b"<svg>", "image/svg+xml").status_code == 415
    assert post(client, wav_bytes(np.zeros(16000)), "audio/wav; codecs=1").status_code == 200
    assert post(client, wav_bytes(np.zeros(16000)), "audio/x-wav").status_code == 200
    assert post(client, b"<svg>" * 100).status_code == 422
    assert post(client, bytes(voice.MAX_WAV_BYTES + 1)).status_code == 413


def test_model_setup_error_is_recoverable(client, monkeypatch):
    def missing(_):
        raise OSError("private file path")

    monkeypatch.setattr(voice, "_get_model", missing)
    result = post(client, wav_bytes(128 * np.sin(np.arange(16000) * 0.13)))
    assert result.status_code == 503
    assert result.json()["error"]["message"] == "The local voice model could not be loaded."


def test_missing_model_download_runs_once_and_transcribes_the_same_clip(monkeypatch, tmp_path):
    name = "Systran/test-small-voice"
    client = TestClient(create_app(Settings(
        repository_backend="json", voice_model=name, voice_auto_download=True,
    )))
    started = Event()
    complete = Event()
    allow_download = Event()
    downloads = []

    def fetch(model_name, *, local_files_only=False, use_auth_token=None):
        assert model_name == name
        if local_files_only:
            if not complete.is_set():
                raise FileNotFoundError("Missing model snapshot")
        else:
            assert use_auth_token is False
            downloads.append(model_name)
            started.set()
            if allow_download.wait(5):
                for filename in ("model.bin", "config.json", "tokenizer.json"):
                    (tmp_path / filename).touch()
                complete.set()
        return str(tmp_path)

    def recognize(_samples, **_settings):
        return iter([SimpleNamespace(text="Zinc Oxide", words=[])]), None

    monkeypatch.setattr(whisper_utils, "download_model", fetch)
    monkeypatch.setattr(
        faster_whisper, "WhisperModel",
        lambda *args, **kwargs: SimpleNamespace(transcribe=recognize),
    )
    raw = wav_bytes(128 * np.sin(np.arange(16000) * 0.13))
    try:
        first = post(client, raw)
        assert first.status_code == 503
        assert "Retry clip" in first.json()["error"]["message"]
        assert started.wait(2)
        assert post(client, raw).status_code == 503
    finally:
        allow_download.set()
    assert complete.wait(2)
    assert post(client, raw).json()["transcript"] == "Zinc Oxide"
    assert downloads == [name]


def test_product_dictation_skips_ingredient_hints(client, monkeypatch):
    def recognize(_samples, **settings):
        assert not settings["hotwords"]
        return iter([SimpleNamespace(text="Brand Next Daily Cream", words=[])]), None

    monkeypatch.setattr(voice, "_get_model", lambda _: SimpleNamespace(transcribe=recognize))
    raw = wav_bytes(128 * np.sin(np.arange(16000) * 0.13))
    assert post(client, raw, mode="product").json()["transcript"] == "Brand Next Daily Cream"
    assert post(client, raw, mode="unknown").status_code == 422
