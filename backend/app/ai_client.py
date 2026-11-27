"""Small OpenRouter client used by backend AI features and smoke checks."""

import os

import httpx

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = "openai/gpt-oss-120b"


class OpenRouterError(Exception):
    """Raised when OpenRouter cannot provide a usable completion."""


class OpenRouterClient:
    def __init__(self, api_key: str | None = None, http_client: httpx.AsyncClient | None = None):
        self.api_key = api_key if api_key is not None else os.getenv("OPENROUTER_API_KEY", "")
        self.http_client = http_client or httpx.AsyncClient(timeout=30.0)
        self._owns_http_client = http_client is None

    async def complete(self, messages: list[dict[str, str]], response_format: dict | None = None) -> str:
        if not self.api_key:
            raise OpenRouterError("OPENROUTER_API_KEY is not configured")
        try:
            payload = {"model": OPENROUTER_MODEL, "messages": messages}
            if response_format:
                payload["response_format"] = response_format
                # Only route to providers that enforce the requested format.
                payload["provider"] = {"require_parameters": True}
            response = await self.http_client.post(
                OPENROUTER_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
            content = data["choices"][0]["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise OpenRouterError("OpenRouter returned an empty response")
            return content.strip()
        except OpenRouterError:
            raise
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as exc:
            # Do not include the provider response or request headers: they may contain secrets.
            raise OpenRouterError("OpenRouter request failed") from exc

    async def close(self) -> None:
        if self._owns_http_client:
            await self.http_client.aclose()
