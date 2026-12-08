"""Accept short recordings for transcription by the local backend."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from app.core.config import Settings, get_settings
from app.schemas.voice import VoiceTranscript
from app.services.voice import MAX_WAV_BYTES, VoiceMode, transcribe_voice

router = APIRouter(prefix="/api/voice", tags=["voice"])


_ALLOWED_WAV_TYPES = {"audio/wav", "audio/wave", "audio/x-wav"}


@router.post("/transcribe", response_model=VoiceTranscript)
async def transcribe_recording(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    mode: VoiceMode = "ingredient",
) -> VoiceTranscript:
    request.app.state.voice_limiter.check(request)
    media_type = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    if media_type not in _ALLOWED_WAV_TYPES:
        raise HTTPException(415, "Voice dictation requires WAV audio.")

    declared_size = request.headers.get("content-length")
    if declared_size and declared_size.isascii() and declared_size.isdecimal():
        if int(declared_size) > MAX_WAV_BYTES:
            raise HTTPException(413, "Record up to 30 seconds at a time.")

    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > MAX_WAV_BYTES:
            raise HTTPException(413, "Record up to 30 seconds at a time.")
        raw.extend(chunk)
    return await run_in_threadpool(
        transcribe_voice, bytes(raw), settings.voice_model, settings.voice_auto_download, mode,
    )
