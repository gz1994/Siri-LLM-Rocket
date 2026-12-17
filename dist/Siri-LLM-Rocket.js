/*
Siri-LLM-Rocket

MIT License

Copyright (c) 2026 Siri-LLM-Rocket contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

# 第三方版权声明

文本 SSE 生成器改编自 Siri-LLM 的 src/siri.mjs（固定提交 be76684040017d70d26532447f9d571521dccf3a）。改动包括缩小为单轮文本、限制输入与生成固定摘要。项目未捆绑 @nsnanocat/util。

https://github.com/githubdulong/Script/blob/be76684040017d70d26532447f9d571521dccf3a/BabyBackup/siri-llm/src/siri.mjs

MIT License

Copyright (c) 2026 baby (Yu9191)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(() => {
  // src/errors.js
  var RocketError = class extends Error {
    constructor(code, status) {
      super(code);
      this.code = code;
      this.status = status;
    }
  };
  var messages = {
    config: "\u8BF7\u5148\u586B\u5199\u5E76\u68C0\u67E5\u6A21\u578B\u914D\u7F6E\u3002",
    transport: "\u5F53\u524D Shadowrocket \u73AF\u5883\u7684\u91CD\u5B9A\u5411\u63A7\u5236\u5C1A\u672A\u9A8C\u8BC1\u3002",
    invalid_input: "\u8FD9\u6761\u8BF7\u6C42\u4E0D\u7B26\u5408\u5355\u8F6E\u6587\u672C\u683C\u5F0F\u3002",
    redirect: "\u6A21\u578B\u63A5\u53E3\u8FD4\u56DE\u4E86\u91CD\u5B9A\u5411\uFF0C\u5DF2\u7ED3\u675F\u672C\u6B21\u8FDE\u63A5\u3002",
    timeout: "\u7B49\u5F85\u6A21\u578B\u56DE\u7B54\u8D85\u65F6\u3002",
    network: "\u65E0\u6CD5\u8FDE\u63A5\u5230\u6A21\u578B\u63A5\u53E3\u3002",
    auth: "\u6A21\u578B\u63A5\u53E3\u62D2\u7EDD\u4E86\u51ED\u8BC1\uFF0C\u8BF7\u68C0\u67E5\u5BC6\u94A5\u3002",
    quota: "\u6A21\u578B\u63A5\u53E3\u9650\u6D41\u6216\u989D\u5EA6\u4E0D\u8DB3\u3002",
    unavailable: "\u6A21\u578B\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\u3002",
    upstream: "\u6A21\u578B\u63A5\u53E3\u62D2\u7EDD\u4E86\u8BF7\u6C42\u3002",
    response: "\u6A21\u578B\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u53EF\u7528\u7684\u6587\u672C\u3002",
    runtime: "\u5F53\u524D\u811A\u672C\u8FD0\u884C\u73AF\u5883\u65E0\u6CD5\u5B8C\u6210\u64CD\u4F5C\u3002",
    internal: "\u672C\u6B21\u5904\u7406\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u6A21\u5757\u914D\u7F6E\u3002"
  };
  function publicError(error) {
    if (error instanceof RocketError && Object.prototype.hasOwnProperty.call(messages, error.code)) {
      return { code: error.code, message: messages[error.code], status: error.status };
    }
    return { code: "internal", message: messages.internal };
  }

  // src/security.js
  var SIRI_HOST = "prod-yabuli.qianwen.com";
  var SIRI_PATTERN = String.raw`^https:\/\/prod-yabuli\.qianwen\.com\/v1\/sessions\/responses(?:\?[^#]*)?$`;
  var SIRI_URL = new RegExp(SIRI_PATTERN);
  function modelEndpoint(value) {
    if (typeof value !== "string" || value.length > 512) throw new RocketError("config");
    const match = /^https:\/\/([a-z0-9.-]+)(?::([0-9]{1,5}))?(\/[a-z0-9._~/-]*)?$/i.exec(value);
    if (!match || match[0] !== value) throw new RocketError("config");
    const [, rawHost, port, rawPath = ""] = match;
    const host = rawHost.toLowerCase();
    const labels = host.split(".");
    if (host.length > 253 || labels.length < 2 || host === SIRI_HOST || !/^[a-z]{2,63}$/.test(labels[labels.length - 1]) || /\.(?:localhost|local|internal|onion|invalid|test)$/.test(host) || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) || port && (Number(port) < 1 || Number(port) > 65535)) {
      throw new RocketError("config");
    }
    if (/\/\//.test(rawPath) || rawPath.split("/").some((part) => part === "." || part === "..")) {
      throw new RocketError("config");
    }
    const origin = "https://" + host + (port && Number(port) !== 443 ? ":" + Number(port) : "");
    const path = rawPath.replace(/\/$/, "");
    return origin + (path.endsWith("/chat/completions") ? path : path + "/chat/completions");
  }
  function headerValue(headers, name) {
    if (!headers || typeof headers !== "object") return "";
    const values = Object.entries(headers).filter(([key]) => key.toLowerCase() === name);
    if (values.length > 1) throw new RocketError("invalid_input");
    if (!values.length) return "";
    if (typeof values[0][1] !== "string") throw new RocketError("invalid_input");
    return values[0][1];
  }

  // src/config.js
  var defaults = {
    enabled: false,
    timeoutMs: 4500,
    fallback: "local",
    mode: "chat",
    transportVerified: false,
    systemPrompt: "\u8BF7\u7528\u7B80\u4F53\u4E2D\u6587\u76F4\u63A5\u3001\u7B80\u6D01\u5730\u56DE\u7B54\uFF0C\u9002\u5408\u8BED\u97F3\u64AD\u62A5\u3002"
  };
  var fields = /* @__PURE__ */ new Set([
    ...Object.keys(defaults),
    "baseUrl",
    "model",
    "apiKey",
    "credentialEndpoint"
  ]);
  var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  function decodeArgument(encoded) {
    if (encoded.length > 18e3 || !/^[A-Za-z0-9_-]+$/.test(encoded) || encoded.length % 4 === 1) {
      throw new RocketError("config");
    }
    let buffered = 0;
    let bits = 0;
    let bytes = "";
    for (const char of encoded) {
      buffered = buffered << 6 | alphabet.indexOf(char);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes += "%" + (buffered >> bits & 255).toString(16).padStart(2, "0");
      }
    }
    try {
      return JSON.parse(decodeURIComponent(bytes));
    } catch {
      throw new RocketError("config");
    }
  }
  function readArgument(argument) {
    if (argument == null || argument === "") return validateConfig({});
    if (typeof argument === "object" && !Array.isArray(argument) && Object.keys(argument).length === 1 && typeof argument.rocket === "string") {
      return validateConfig(decodeArgument(argument.rocket));
    }
    const match = typeof argument === "string" && /^rocket=([A-Za-z0-9_-]+)$/.exec(argument);
    if (match && match[0] === argument) return validateConfig(decodeArgument(match[1]));
    throw new RocketError("config");
  }
  function validateConfig(values) {
    var _a;
    if (!values || typeof values !== "object" || Array.isArray(values) || Object.keys(values).some((key) => !fields.has(key))) throw new RocketError("config");
    const cfg = { ...defaults, ...values };
    if (typeof cfg.enabled !== "boolean" || typeof cfg.transportVerified !== "boolean" || !Number.isInteger(cfg.timeoutMs) || cfg.timeoutMs < 500 || cfg.timeoutMs > 7e3 || !["local", "qwen"].includes(cfg.fallback) || !["chat", "test", "probe"].includes(cfg.mode) || typeof cfg.systemPrompt !== "string" || cfg.systemPrompt.length > 2e3 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(cfg.systemPrompt)) {
      throw new RocketError("config");
    }
    if (!cfg.enabled) return cfg;
    if (typeof cfg.model !== "string" || !cfg.model.trim() || cfg.model.length > 128 || /[\u0000-\u001f\u007f]/.test(cfg.model)) throw new RocketError("config");
    const endpoint = modelEndpoint(cfg.baseUrl);
    const apiKey = (_a = cfg.apiKey) != null ? _a : "";
    if (typeof apiKey !== "string" || apiKey.length > 512 || apiKey && !/^[!-~]+$/.test(apiKey) || cfg.mode === "probe" && apiKey || apiKey && cfg.credentialEndpoint !== endpoint || cfg.mode !== "chat" && cfg.fallback !== "local") throw new RocketError("config");
    if (cfg.mode !== "probe" && !cfg.transportVerified) throw new RocketError("transport");
    return { ...cfg, endpoint, apiKey, model: cfg.model.trim() };
  }

  // src/logger.js
  function logResult(runtime, started, kind, error) {
    const { code, status } = error ? publicError(error) : { code: "ok" };
    const record = { event: kind, code, ms: Math.max(0, Date.now() - started) };
    if (Number.isInteger(status) && status >= 100 && status <= 599) record.status = status;
    try {
      runtime.log(record);
    } catch {
    }
  }

  // src/providers/openai.js
  var TEST_PROMPT = "\u8FDE\u63A5\u6D4B\u8BD5\u3002\u8BF7\u56DE\u590D pong\u3002";
  var PROBE_KEY = "rocket-redirect-probe-no-secret";
  async function callModel(runtime, config, question) {
    var _a, _b, _c;
    const headers = { Accept: "application/json", "Content-Type": "application/json" };
    const { mode, apiKey } = config;
    if (mode === "probe") headers.Authorization = "Bearer " + PROBE_KEY;
    else if (apiKey) headers.Authorization = "Bearer " + apiKey;
    const messages2 = [];
    if (mode === "chat" && config.systemPrompt) {
      messages2.push({ role: "system", content: config.systemPrompt });
    }
    messages2.push({ role: "user", content: mode === "chat" ? question : TEST_PROMPT });
    const response = await runtime.post(config.endpoint, {
      headers,
      body: JSON.stringify({ model: config.model, stream: false, messages: messages2 }),
      timeoutMs: config.timeoutMs
    });
    const { status, body } = response;
    if (status >= 300 && status < 400) {
      if (mode === "probe") return "\u5DF2\u89C2\u5BDF\u5230 HTTP " + status + "\u3002\u8BF7\u6838\u5BF9\u8DF3\u8F6C\u76EE\u6807\u7684\u8BBF\u95EE\u8BB0\u5F55\uFF0C\u786E\u8BA4\u6CA1\u6709\u7B2C\u4E8C\u6B21\u8BF7\u6C42\u3002";
      throw new RocketError("redirect", status);
    }
    if (mode === "probe") return "\u6CA1\u6709\u89C2\u5BDF\u5230 3xx\u3002\u8BF7\u68C0\u67E5\u63A2\u9488\u5730\u5740\u4E0E\u8BBF\u95EE\u8BB0\u5F55\u3002";
    if (status === 401 || status === 403) throw new RocketError("auth", status);
    if (status === 429) throw new RocketError("quota", status);
    if (status >= 500 && status <= 599) throw new RocketError("unavailable", status);
    if (!Number.isInteger(status) || status < 200 || status >= 300) throw new RocketError("upstream", status);
    try {
      const type = headerValue(response.headers, "content-type");
      if (type && !/^application\/json(?:\s*;|$)/i.test(type) || typeof body !== "string" || !body || body.length > 196608) throw new RocketError("response", status);
      const parsed = JSON.parse(body);
      const content = (_c = (_b = (_a = parsed == null ? void 0 : parsed.choices) == null ? void 0 : _a[0]) == null ? void 0 : _b.message) == null ? void 0 : _c.content;
      if ((parsed == null ? void 0 : parsed.error) || typeof content !== "string" || !content.trim() || content.length > 12e3 || apiKey && content.includes(apiKey)) {
        throw new RocketError("response", status);
      }
      return mode === "test" ? "\u6A21\u578B\u8FDE\u63A5\u6D4B\u8BD5\u901A\u8FC7\u3002" : content.trim();
    } catch {
      throw new RocketError("response", status);
    }
  }

  // src/protocol/siri.js
  var groups = /* @__PURE__ */ new Set(["siri.tqa", "siri.multimodal.norti"]);
  var textTypes = /* @__PURE__ */ new Set(["text", "input_text"]);
  var LIMIT = 16e3;
  function isCandidate(request) {
    return typeof (request == null ? void 0 : request.url) === "string" && !/[\u0000-\u0020\u007f]/.test(request.url) && SIRI_URL.test(request.url);
  }
  function parseSiriQuestion(request) {
    var _a, _b, _c, _d;
    const invalid = () => new RocketError("invalid_input");
    if ((request == null ? void 0 : request.method) !== "POST" || typeof request.body !== "string" || !request.body || request.body.length > 65536) throw invalid();
    const contentType = headerValue(request.headers, "content-type");
    if (contentType && !/^application\/json(?:\s*;|$)/i.test(contentType)) throw invalid();
    const agent = headerValue(request.headers, "user-agent").trim();
    if (agent && !/^Siri\b/i.test(agent)) throw invalid();
    let body;
    try {
      body = JSON.parse(request.body);
    } catch {
      throw invalid();
    }
    const group = (_a = body == null ? void 0 : body.configuration) == null ? void 0 : _a.response_configuration_group_id;
    const property = (_c = (_b = body == null ? void 0 : body.response_format) == null ? void 0 : _b.json_schema) == null ? void 0 : _c.content_property;
    if (typeof group !== "string" || !groups.has(group.toLowerCase()) || property !== void 0 && property !== "content" || !Array.isArray(body == null ? void 0 : body.input) || body.input.length !== 1) throw invalid();
    const item = body.input[0];
    if ((item == null ? void 0 : item.type) !== "message" || ((_d = item.message) == null ? void 0 : _d.role) !== "user") throw invalid();
    const content = item.message.content;
    const parts = typeof content === "string" ? [{ type: "text", text: content }] : content;
    if (!Array.isArray(parts) || !parts.length || parts.length > 32 || parts.some((part) => !textTypes.has(part == null ? void 0 : part.type) || typeof part.text !== "string" || Object.keys(part).some((key) => key !== "type" && key !== "text"))) throw invalid();
    const question = parts.map((part) => part.text.trim()).filter(Boolean).join("\n");
    if (!question || question.length > LIMIT) throw invalid();
    return question;
  }
  var prefix = "session.response.choices[]";
  var itemEvent = prefix + ".items[]";
  var contentEvent = itemEvent + ".message.content[]";
  var protocolModel = "qwenapp-apple-tqa";
  var frame = (name, payload) => "event: " + name + "\ndata: " + JSON.stringify({ [name]: payload, type: name }) + "\n\n";
  var text = (value) => ({ type: "text", text: { annotations: [], value } });
  var message = (content) => ({ type: "message", message: { role: "assistant", content } });
  function sessionLabel() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (digit) => {
      const value = Math.floor(Math.random() * 16);
      return (digit === "x" ? value : value & 3 | 8).toString(16);
    });
  }
  function buildSiriResponse(answer, { now = () => Math.floor(Date.now() / 1e3), uuid = sessionLabel } = {}) {
    const created = now();
    const sessionId = "sess_" + uuid();
    const responseId = "resp_" + uuid().replace(/-/g, "");
    const choiceId = "choice_" + uuid();
    const continueUrl = "https://m.qianwen.com/";
    const indices = { choice_index: 0, item_index: 0 };
    const response = {
      notices: [],
      session_id: sessionId,
      created_at: created,
      model: protocolModel,
      id: responseId,
      choices: [],
      object: "session.response"
    };
    const frames = [
      frame("session.created", {
        expires_at: created + 600,
        expires_after: { seconds: 600, anchor: "last_active_at" },
        last_active_at: created,
        created_at: created,
        id: sessionId,
        object: "session"
      }),
      frame("session.response.created", response),
      frame(prefix + ".added", {
        index: 0,
        choice: { output: [], id: choiceId, continue_url: continueUrl, status: "incomplete" }
      }),
      frame(itemEvent + ".added", { choice_index: 0, item: message([]), index: 0 }),
      frame(contentEvent + ".added", { ...indices, index: 0, content: text("") })
    ];
    const appendDelta = (delta) => frames.push(frame(contentEvent + ".text.value.delta", {
      ...indices,
      content_index: 0,
      delta
    }));
    const chars = Array.from(answer);
    const fragments = [];
    for (let i = 0; i < chars.length; i += 40) {
      fragments.push(JSON.stringify(chars.slice(i, i + 40).join("")).slice(1, -1));
    }
    if (!fragments.length) fragments.push("");
    fragments[0] = '{"content":"' + fragments[0];
    fragments.push('","suggestions":["","",""],"summary":"Siri \u95EE\u7B54"}');
    fragments.forEach(appendDelta);
    const full = fragments.join("");
    const item = message([text(full)]);
    const choice = { output: [item], moderation: [], id: choiceId, continue_url: continueUrl, status: "completed" };
    frames.push(
      frame(contentEvent + ".text.value.done", { ...indices, content_index: 0, value: full }),
      frame(contentEvent + ".done", { ...indices, index: 0, content: text(full) }),
      frame(itemEvent + ".done", { choice_index: 0, item, index: 0 }),
      frame(prefix + ".completed", { index: 0, choice }),
      frame(prefix + ".done", { index: 0, choice }),
      frame("session.response.done", { ...response, created_at: now(), choices: [choice] })
    );
    return {
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
      body: frames.join("")
    };
  }

  // src/main.js
  var fallbackErrors = /* @__PURE__ */ new Set(["network", "timeout", "unavailable"]);
  function localStop(runtime, code = 400) {
    runtime.complete({ response: {
      status: code,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      body: "Siri-LLM-Rocket \u5DF2\u5728\u672C\u5730\u7ED3\u675F\u6B64\u8BF7\u6C42\u3002"
    } });
  }
  async function handleRequest(runtime) {
    const started = Date.now();
    let kind = "request";
    try {
      if (!isCandidate(runtime.request)) {
        runtime.complete({});
        return;
      }
      const question = parseSiriQuestion(runtime.request);
      let config;
      try {
        config = readArgument(runtime.argument);
        if (!config.enabled) {
          runtime.complete({ response: buildSiriResponse("\u6A21\u5757\u5C1A\u672A\u914D\u7F6E\u3002\u5173\u95ED\u6A21\u5757\u5373\u53EF\u6062\u590D\u539F\u751F\u5343\u95EE\u3002") });
          logResult(runtime, started, "unconfigured");
          return;
        }
        kind = config.mode;
        const answer = await callModel(runtime, config, question);
        runtime.complete({ response: buildSiriResponse(answer) });
        logResult(runtime, started, kind);
      } catch (error) {
        const detail = publicError(error);
        logResult(runtime, started, kind, error);
        if ((config == null ? void 0 : config.mode) === "chat" && config.fallback === "qwen" && fallbackErrors.has(detail.code)) {
          runtime.complete({});
        } else {
          runtime.complete({ response: buildSiriResponse(detail.message) });
        }
      }
    } catch (error) {
      logResult(runtime, started, kind, error);
      localStop(runtime);
    }
  }

  // src/runtime.js
  function createRuntime(host) {
    let completed = false;
    return {
      request: host.$request,
      argument: host.$argument,
      complete(result) {
        if (completed) return;
        completed = true;
        host.$done(result);
      },
      post(url, { headers, body, timeoutMs }) {
        const client = host.$httpClient;
        if (typeof (client == null ? void 0 : client.post) !== "function" || typeof host.setTimeout !== "function" || typeof host.clearTimeout !== "function") throw new RocketError("runtime");
        return new Promise((resolve, reject) => {
          let settled = false;
          const settle = (callback, value) => {
            if (settled) return;
            settled = true;
            host.clearTimeout(timer);
            callback(value);
          };
          const timer = host.setTimeout(() => settle(reject, new RocketError("timeout")), timeoutMs);
          try {
            client.post({
              url,
              headers,
              body,
              timeout: timeoutMs / 1e3,
              "auto-redirect": false,
              "auto-cookie": false
            }, (error, response, data) => {
              var _a;
              if (error) {
                const details = typeof error === "string" ? error : error == null ? void 0 : error.message;
                const code = typeof details === "string" && /timed?\s*out|timeout/i.test(details) ? "timeout" : "network";
                settle(reject, new RocketError(code));
                return;
              }
              settle(resolve, {
                status: Number((_a = response == null ? void 0 : response.status) != null ? _a : response == null ? void 0 : response.statusCode),
                headers: response == null ? void 0 : response.headers,
                body: data
              });
            });
          } catch {
            settle(reject, new RocketError("runtime"));
          }
        });
      },
      log(record) {
        var _a;
        if (typeof ((_a = host.console) == null ? void 0 : _a.log) === "function") host.console.log(JSON.stringify(record));
      }
    };
  }

  // src/entry.js
  if (typeof globalThis.$done === "function") {
    void handleRequest(createRuntime(globalThis));
  }
})();
