"""Provider interface for one tool-free, read-only evidence selection."""

from typing import Protocol


class LLMProvider(Protocol):
    def generate(self, *, system: str, data: str) -> str | None:
        """Return structured selection JSON, or None when inference is unavailable."""
        ...


class DisabledLLMProvider:
    def generate(self, *, system: str, data: str) -> None:
        return None
