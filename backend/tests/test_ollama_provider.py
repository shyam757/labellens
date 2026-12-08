import json
from io import BytesIO
from unittest.mock import patch

import pytest


@pytest.mark.parametrize("url", [
    "https://ollama.com", "http://10.0.0.5", "http://127.0.0.1/redirect",
    "http://user@127.0.0.1", "http://loopback.example",
])
def test_provider_accepts_only_loopback_origins(url):
    from app.services.llm import OllamaLLMProvider

    with pytest.raises(ValueError):
        OllamaLLMProvider(url, "gemma3")


def wire_response(payload, status=200):
    response = BytesIO(json.dumps(payload).encode())
    response.status = status
    return response


def test_prompt_only_sent_to_installed_local_model():
    from app.services.llm import OllamaLLMProvider

    tags = {"models": [{"name": "gemma3:latest", "details": {"format": "gguf"}}]}
    chat = {"done": True, "message": {"role": "assistant", "content": '{"bullets":[]}'}}
    with patch("app.services.llm.ollama.HTTPConnection") as transport:
        connection = transport.return_value
        connection.getresponse.side_effect = [wire_response(tags), wire_response(chat)]
        provider = OllamaLLMProvider("http://localhost:11434", "gemma3")
        assert provider.generate(system="rules", data="label data") == '{"bullets":[]}'
        first, second = connection.request.call_args_list
        assert first.args[:2] == ("GET", "/api/tags")
        assert second.args[:2] == ("POST", "/api/chat")
        body = json.loads(second.kwargs["body"])
        assert body["messages"] == [
            {"role": "system", "content": "rules"}, {"role": "user", "content": "label data"}
        ]
        assert body["stream"] is False
        assert "tools" not in body


@pytest.mark.parametrize("tags,status", [
    ({"models": []}, 200),
    ({"models": [{"name": "gemma3:latest", "remote_host": "https://ollama.com",
                  "details": {"format": "gguf"}}]}, 200),
    ({"models": [{"name": "gemma3:latest", "remote_model": "remote",
                  "details": {"format": "gguf"}}]}, 200),
    ({"models": [{"name": "gemma3:latest", "details": {}}]}, 200),
    ({}, 307),
])
def test_missing_local_weights_or_redirect_prevents_prompt_transmission(tags, status):
    from app.services.llm import OllamaLLMProvider

    with patch("app.services.llm.ollama.HTTPConnection") as transport:
        connection = transport.return_value
        connection.getresponse.return_value = wire_response(tags, status)
        provider = OllamaLLMProvider("http://127.0.0.1:11434", "gemma3")
        assert provider.generate(system="rules", data="label data") is None
        assert [call.args[1] for call in connection.request.call_args_list] == ["/api/tags"]
