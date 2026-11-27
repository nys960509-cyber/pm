import asyncio
import json

import httpx
import pytest

from app.ai_client import OPENROUTER_MODEL, OPENROUTER_URL, OpenRouterClient, OpenRouterError


def test_complete_sends_expected_request_and_returns_content():
    requests = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json={"choices": [{"message": {"content": "  4\n"}}]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
            return await OpenRouterClient("test-secret", http_client).complete([{"role": "user", "content": "What is 2+2?"}])

    result = asyncio.run(run())

    assert result == "4"
    request = requests[0]
    assert str(request.url) == OPENROUTER_URL
    assert request.headers["Authorization"] == "Bearer test-secret"
    payload = request.read().decode()
    assert f'"model":"{OPENROUTER_MODEL}"' in payload
    assert '"content":"What is 2+2?"' in payload
    assert "response_format" not in payload


def test_complete_requires_providers_to_enforce_a_response_format():
    requests = []
    response_format = {"type": "json_schema", "json_schema": {"name": "result"}}

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
            await OpenRouterClient("test-secret", http_client).complete(
                [{"role": "user", "content": "return json"}], response_format=response_format
            )

    asyncio.run(run())
    payload = json.loads(requests[0].read())
    assert payload["response_format"] == response_format
    assert payload["provider"] == {"require_parameters": True}


def test_complete_reports_provider_errors_without_leaking_key():
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text="bad key test-secret")

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
            return await OpenRouterClient("test-secret", http_client).complete([{"role": "user", "content": "hello"}])

    with pytest.raises(OpenRouterError, match="request failed") as error:
        asyncio.run(run())

    assert "test-secret" not in str(error.value)


def test_complete_rejects_malformed_provider_response():
    async def run():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(lambda _request: httpx.Response(200, json={"choices": []}))
        ) as http_client:
            return await OpenRouterClient("test-secret", http_client).complete([{"role": "user", "content": "hello"}])

    with pytest.raises(OpenRouterError, match="request failed"):
        asyncio.run(run())


def test_complete_requires_api_key(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    client = OpenRouterClient()
    async def run():
        try:
            await client.complete([{"role": "user", "content": "hello"}])
        finally:
            await client.close()

    with pytest.raises(OpenRouterError, match="not configured"):
        asyncio.run(run())
