"""Bounded microphone audio preparation and offline Whisper inference."""

import logging
import struct
from functools import lru_cache
from pathlib import Path
from threading import Lock, Thread
from time import monotonic
from typing import TYPE_CHECKING, Literal

import numpy as np
from fastapi import HTTPException

from app.schemas.voice import VoiceTranscript

if TYPE_CHECKING:
    from faster_whisper import WhisperModel

SAMPLE_RATE = 16_000
MAX_SECONDS = 32  # Allows for the browser's final compressed frame at the 30-second cutoff.
MAX_WAV_BYTES = 44 + 2 * SAMPLE_RATE * MAX_SECONDS
VoiceMode = Literal["ingredient", "product"]
_INFERENCE = Lock()
_LOGGER = logging.getLogger(__name__)
_MODEL_FILES = ("config.json", "model.bin", "tokenizer.json")
_HINTS = (
    "Shea butter, stearic acid, cetearyl alcohol, cetostearyl alcohol, polysorbate, "
    "phenoxyethanol, parfum, zinc oxide, niacinamide, hyaluronic acid, "
    "grape extract, apple extract, pineapple extract, strawberry extract"
)


@lru_cache(maxsize=1)
def _get_model(model_name: str) -> "WhisperModel":
    from faster_whisper import WhisperModel
    from faster_whisper.utils import download_model

    directory = Path(model_name)
    if not directory.is_dir():
        directory = Path(download_model(model_name, local_files_only=True))
    # A Hub snapshot can appear in the cache before all of its files are present.
    # A missing tokenizer would also make Faster Whisper try to download a default one.
    if not all((directory / filename).is_file() for filename in _MODEL_FILES):
        raise FileNotFoundError("The local voice model is incomplete.")
    return WhisperModel(
        str(directory), device="cpu", compute_type="int8", cpu_threads=2, local_files_only=True,
    )


class _ModelDownload:
    def __init__(self, model_name: str) -> None:
        self.model_name = model_name
        self.thread: Thread | None = None
        self.retry_at = 0.0

    def _run(self) -> None:
        from faster_whisper.utils import download_model

        try:
            download_model(self.model_name, use_auth_token=False)
        except Exception as exc:
            _LOGGER.warning("Voice model download failed (%s).", type(exc).__name__)
        finally:
            self.retry_at = monotonic() + 60

    def schedule(self) -> str:
        # Called while the request holds _INFERENCE, so simultaneous clips share one download.
        preparing = (
            "The local voice model is downloading for first use. "
            "Wait a moment, then choose Retry clip."
        )
        if self.thread and self.thread.is_alive():
            return preparing
        if monotonic() < self.retry_at:
            return "The model download did not finish. Check connectivity, then retry in a minute."
        self.thread = Thread(target=self._run, name="voice-model-download", daemon=True)
        self.thread.start()
        return preparing


@lru_cache(maxsize=4)
def _model_download(model_name: str) -> _ModelDownload:
    return _ModelDownload(model_name)


def _read_wav(raw: bytes) -> np.ndarray:
    invalid = "The recording is unreadable. Record a new clip and try again."
    if len(raw) < 44:
        raise HTTPException(422, invalid)
    (
        riff, size, wave, fmt, fmt_size, codec, channels, rate, byte_rate, align, bits, data,
        data_size,
    ) = struct.unpack_from("<4sI4s4sIHHIIHH4sI", raw)
    if (
        (riff, wave, fmt, data) != (b"RIFF", b"WAVE", b"fmt ", b"data")
        or (fmt_size, codec, channels, rate, byte_rate, align, bits)
        != (16, 1, 1, SAMPLE_RATE, SAMPLE_RATE * 2, 2, 16)
        or size != len(raw) - 8 or data_size != len(raw) - 44 or data_size % 2
    ):
        raise HTTPException(422, invalid)
    if data_size < SAMPLE_RATE // 2:
        raise HTTPException(422, "Record at least a short ingredient name before stopping.")
    return np.frombuffer(raw, dtype="<i2", offset=44).astype(np.float32) / 32768


def transcribe_voice(
    raw: bytes,
    model_name: str,
    auto_download: bool = False,
    mode: VoiceMode = "ingredient",
) -> VoiceTranscript:
    samples = _read_wav(raw)
    samples -= samples.mean()
    peak = float(np.max(np.abs(samples)))
    if peak < 0.0003:
        return VoiceTranscript(transcript="", quiet_audio=True)

    # Raise quiet audio without clipping. The cap prevents boosting silence into loud noise.
    level = float(np.percentile(np.abs(samples), 98))
    quiet = level < 0.02
    samples *= min(32.0, 0.95 / peak, 0.20 / max(level, 0.0001))

    if not _INFERENCE.acquire(blocking=False):
        raise HTTPException(503, "Another recording is being transcribed. Try again shortly.")
    try:
        try:
            model = _get_model(model_name)
        except FileNotFoundError as exc:
            detail = (
                _model_download(model_name).schedule()
                if auto_download and not Path(model_name).is_dir()
                else "The server needs its voice model files. Finish setup, then choose Retry clip."
            )
            raise HTTPException(503, detail) from exc
        except (OSError, ValueError, RuntimeError) as exc:
            raise HTTPException(503, "The local voice model could not be loaded.") from exc
        segments, _ = model.transcribe(
            samples, language="en", beam_size=5, temperature=0,
            # A short clip cannot contain a long answer. Cap decoding if the model repeats itself.
            max_new_tokens=max(24, min(192, round(len(samples) / SAMPLE_RATE * 12))),
            condition_on_previous_text=False, vad_filter=True,
            vad_parameters={"threshold": 0.30, "min_speech_duration_ms": 100, "speech_pad_ms": 350},
            hotwords=_HINTS if mode == "ingredient" else None, word_timestamps=True,
        )
        finished = list(segments)
    finally:
        _INFERENCE.release()

    words = dict.fromkeys(
        word.word.strip()
        for segment in finished
        for word in segment.words or ()
        if word.probability < 0.6 and word.word.strip()
    )
    return VoiceTranscript(
        transcript=" ".join(segment.text.strip() for segment in finished).strip()[:3000],
        uncertain_words=list(words)[:20], quiet_audio=quiet,
    )
