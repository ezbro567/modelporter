import { createServer as httpCreateServer } from "node:http";
import { pathToFileURL } from "node:url";

const json = (status, value) => ({
  status,
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(value),
});

export function createHandler({ backendUrl = "http://127.0.0.1:11434", backendFetch = fetch } = {}) {
  const root = backendUrl.replace(/\/+$/, "");
  return async function handle(request) {
    const url = new URL(request.url, "http://127.0.0.1");
    if (request.method === "GET" && url.pathname === "/health") {
      return json(200, { status: "ok" });
    }
    if (request.method === "GET" && url.pathname === "/v1/models") {
      try {
        const upstream = await backendFetch(root + "/api/tags");
        if (!upstream.ok) return json(502, { error: "Ollama returned an error." });
        const data = await upstream.json();
        return json(200, {
          object: "list",
          data: (data.models ?? []).map((item) => ({
            id: item.name, object: "model", created: 0, owned_by: "ollama",
          })),
        });
      } catch {
        return json(502, { error: "Could not reach Ollama." });
      }
    }
    if (request.method === "POST" && url.pathname === "/v1/chat/completions") {
      let input;
      try { input = await request.json(); } catch { return json(400, { error: "Request body must be valid JSON." }); }
      if (!input || typeof input.model !== "string" || !input.model.trim() ||
          !Array.isArray(input.messages) || input.messages.length === 0 ||
          !input.messages.every((m) => m && typeof m.role === "string" &&
            ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string")) {
        return json(400, { error: "Provide a model and non-empty messages with system, user, or assistant roles and string content." });
      }
      if (input.stream === true || input.tools || input.tool_choice) {
        return json(400, { error: "Streaming and tool calls are not supported yet." });
      }
      try {
        const upstream = await backendFetch(root + "/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: input.model, messages: input.messages, stream: false }),
        });
        if (!upstream.ok) return json(502, { error: "Ollama returned an error." });
        const result = await upstream.json();
        const now = Math.floor(Date.now() / 1000);
        return json(200, {
          id: "chatcmpl-" + now,
          object: "chat.completion",
          created: now,
          model: input.model,
          choices: [{ index: 0, message: { role: "assistant", content: result.message?.content ?? "" }, finish_reason: "stop" }],
          usage: {
            prompt_tokens: result.prompt_eval_count ?? 0,
            completion_tokens: result.eval_count ?? 0,
            total_tokens: (result.prompt_eval_count ?? 0) + (result.eval_count ?? 0),
          },
        });
      } catch {
        return json(502, { error: "Could not reach Ollama." });
      }
    }
    return json(404, { error: "Not found." });
  };
}

export function createAppServer(options = {}) {
  const handle = createHandler(options);
  return httpCreateServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const request = new Request("http://127.0.0.1" + req.url, {
      method: req.method,
      headers: req.headers,
      ...(body.length ? { body } : {}),
    });
    const result = await handle(request);
    res.writeHead(result.status, result.headers);
    res.end(result.body);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8080);
  const host = process.env.MODELPORTER_HOST || "127.0.0.1";
  const backendUrl = process.env.MODELPORTER_OLLAMA_URL || "http://127.0.0.1:11434";
  createAppServer({ backendUrl }).listen(port, host, () => {
    console.log(`ModelPorter listening at http://${host}:${port}`);
  });
}
