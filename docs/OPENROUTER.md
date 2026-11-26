# OpenRouter connectivity

The backend client reads `OPENROUTER_API_KEY` from its environment and calls OpenRouter's chat completions API with `openai/gpt-oss-120b`. Provider calls stay on the backend. Errors omit provider response bodies and request headers so credentials are not exposed.

For the optional live check, put `OPENROUTER_API_KEY=...` in the project-root `.env`, then run from `backend/`:

```sh
uv run python -m app.ai_smoke
```

The command loads the root `.env`, asks the model `2 + 2`, and exits with an error unless the answer includes `4`. Routine tests use a mocked HTTP transport and need no key or network access.
