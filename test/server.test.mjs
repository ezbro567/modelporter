import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../server.mjs";

const request = (path, { method = "GET", body } = {}) =>
  new Request("http://localhost" + path, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

test("health endpoint responds without contacting Ollama", async () => {
  const handler = createHandler({ backendFetch: () => { throw new Error("unexpected"); } });
  const response = await handler(request("/health"));
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), { status: "ok" });
});

test("models are exposed in OpenAI list shape", async () => {
  const handler = createHandler({ backendFetch: async (url) => {
    assert.equal(url, "http://127.0.0.1:11434/api/tags");
    return Response.json({ models: [{ name: "qwen2.5:latest" }] });
  } });
  const response = await handler(request("/v1/models"));
  assert.equal(response.status, 200);
  assert.equal((JSON.parse(response.body)).data[0].id, "qwen2.5:latest");
});

test("chat requests are translated to Ollama and responses normalized", async () => {
  const handler = createHandler({ backendFetch: async (url, init) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    const sent = JSON.parse(init.body);
    assert.equal(sent.model, "qwen2.5:latest");
    assert.equal(sent.stream, false);
    return Response.json({ message: { content: "hello" }, prompt_eval_count: 3, eval_count: 2 });
  } });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST", body: { model: "qwen2.5:latest", messages: [{ role: "user", content: "hi" }] },
  }));
  assert.equal(response.status, 200);
  const result = JSON.parse(response.body);
  assert.equal(result.choices[0].message.content, "hello");
  assert.deepEqual(result.usage, { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 });
});

test("invalid chat requests are rejected", async () => {
  const handler = createHandler({ backendFetch: () => { throw new Error("must not call"); } });
  const response = await handler(request("/v1/chat/completions", {
    method: "POST", body: { model: "", messages: [] },
  }));
  assert.equal(response.status, 400);
});

test("unsupported features and upstream failures return safe errors", async () => {
  const unsupported = createHandler();
  const response = await unsupported(request("/v1/chat/completions", {
    method: "POST", body: { model: "x", messages: [{ role: "user", content: "hi" }], stream: true },
  }));
  assert.equal(response.status, 400);
  const failed = createHandler({ backendFetch: async () => new Response("oops", { status: 500 }) });
  assert.equal((await failed(request("/v1/models"))).status, 502);
});
