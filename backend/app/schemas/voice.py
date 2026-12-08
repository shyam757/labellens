"""Reviewable output for local ingredient dictation."""

from pydantic import Field

from app.schemas.analyze import StrictApiSchema


class VoiceTranscript(StrictApiSchema):
    transcript: str = Field(max_length=3000)
    uncertain_words: list[str] = Field(default_factory=list, max_length=20)
    quiet_audio: bool = False
