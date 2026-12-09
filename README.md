# ModelPorter

A small, dependency-free HTTP gateway that lets OpenAI-compatible clients talk to a local [Ollama](https://ollama.com/) server.

ModelPorter currently supports model listing and non-streaming chat completions. It is intentionally narrow: this is a useful starter gateway, not a cloud service or a full OpenAI API clone.

## Requirements

- Node.js 20 or newer
- Ollama running locally with at least one model downloaded

## Run

```sh
ollama serve
ollama pull qwen2.5:latest
npm start
```

The gateway listens on `http://127.0.0.1:8080`. Configure it with:

- `PORT` — HTTP port (default `8080`)
- `MODELPORTER_HOST` — bind address (default `127.0.0.1`)
- `MODELPORTER_OLLAMA_URL` — Ollama URL (default `http://127.0.0.1:11434`)

Keep the gateway bound to loopback unless you add authentication and understand the network exposure. It does not implement API key authentication.

## API

- `GET /health`
- `GET /v1/models`
- `POST /v1/chat/completions`

Example:

```sh
curl http://127.0.0.1:8080/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{"model":"qwen2.5:latest","messages":[{"role":"user","content":"Say hello"}]}'
```

Streaming and tool calls are not supported. Invalid requests return `400`; unreachable or failing Ollama responses return a generic `502`.

## Development

```sh
npm test
```

The test suite uses Node's built-in test runner and does not require Ollama.

## Project status

This is a new project with no claimed external users, downloads, contributors, or adoption history. It does not currently meet the published usage or maintenance signals listed by Claude for Open Source, and it has no established usage or ecosystem importance evidence for OpenAI Codex for Open Source. Eligibility may change as real project activity develops.

## License

MIT. See [LICENSE](LICENSE).
