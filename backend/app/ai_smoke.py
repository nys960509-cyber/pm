"""Opt-in live OpenRouter connectivity check: uv run python -m app.ai_smoke"""

import asyncio
from pathlib import Path

from dotenv import load_dotenv

from app.ai_client import OpenRouterClient, OpenRouterError


async def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    load_dotenv(repo_root / ".env")
    client = OpenRouterClient()
    try:
        prompt = "What is 2 + 2? Reply with only the number."
        answer = await client.complete([{"role": "user", "content": prompt}])
        if "4" not in answer:
            raise OpenRouterError("Smoke check returned an unexpected answer")
        print("OpenRouter smoke check passed (2 + 2 = 4).")
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(main())
