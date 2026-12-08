"""Tool-free chat with an already installed GGUF model on a local Ollama daemon."""

import json
import re
from http.client import HTTPConnection, HTTPException
from urllib.parse import urlsplit

from app.services.llm.citation_validator import SelectionEnvelope


class OllamaLLMProvider:
    def __init__(self, base_url: str, model: str, timeout_seconds: float = 20) -> None:
        origin = urlsplit(base_url)
        if (
            origin.scheme != "http" or origin.hostname not in {"localhost", "127.0.0.1", "::1"}
            or origin.username is not None or origin.password is not None
            or origin.path not in {"", "/"} or origin.query or origin.fragment
        ):
            raise ValueError("Ollama requires a local HTTP loopback origin")
        if (
            not re.fullmatch(r"[a-z0-9][a-z0-9_.-]*(/[a-z0-9][a-z0-9_.-]*)?(:[a-z0-9_.-]+)?",
                             model)
            or "cloud" in model
        ):
            raise ValueError("Choose an installed local Ollama model")
        if not 0 < timeout_seconds <= 120:
            raise ValueError("Ollama timeout must be greater than zero and at most 120 seconds")
        self.host = "::1" if origin.hostname == "::1" else "127.0.0.1"
        self.port = origin.port if origin.port is not None else 80
        self.model = model
        self.timeout_seconds = timeout_seconds

    def _request(self, method: str, path: str, *, payload: dict | None, limit: int) -> dict:
        # Direct connections deliberately have no proxy or redirect handling.
        conn = HTTPConnection(self.host, self.port, timeout=self.timeout_seconds)
        try:
            body = json.dumps(payload).encode() if payload is not None else None
            conn.request(method, path, body=body, headers={"Content-Type": "application/json"})
            response = conn.getresponse()
            if response.status != 200:
                raise ValueError("Ollama request failed")
            raw = response.read(limit + 1)
            if len(raw) > limit:
                raise ValueError("Ollama response too large")
            parsed = json.loads(raw)
            if not isinstance(parsed, dict):
                raise ValueError("Invalid Ollama response")
            return parsed
        finally:
            conn.close()

    def generate(self, *, system: str, data: str) -> str | None:
        try:
            # The local daemon can forward cloud models, including renamed aliases.
            # Check installed weights before sending it any user or retrieved content.
            tags = self._request("GET", "/api/tags", payload=None, limit=1024 * 1024)
            name = self.model if ":" in self.model else f"{self.model}:latest"
            models = tags.get("models")
            if not isinstance(models, list):
                return None
            for entry in models:
                if isinstance(entry, dict) and entry.get("name") in {self.model, name}:
                    details = entry.get("details")
                    if (
                        entry.get("remote_host") or entry.get("remote_model")
                        or not isinstance(details, dict) or details.get("format") != "gguf"
                    ):
                        return None
                    break
            else:
                return None

            response = self._request("POST", "/api/chat", limit=64 * 1024, payload={
                "model": self.model, "stream": False,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": data},
                ],
                "format": SelectionEnvelope.model_json_schema(),
                "options": {"temperature": 0, "num_predict": 512},
            })
            message = response.get("message")
            if response.get("done") is True and isinstance(message, dict):
                content = message.get("content")
                if message.get("role") == "assistant" and isinstance(content, str):
                    return content
        except (OSError, HTTPException, ValueError, RecursionError):
            pass
        return None
