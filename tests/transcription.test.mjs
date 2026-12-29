import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { afterEach, test } from "node:test";
import ts from "typescript";

// Exercise the actual TS service and route without booting Next or adding a
// test runner. Next's server-only build guard is intentionally stubbed here.
const nativeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(file) {
  const absolute = path.resolve(file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const compiledModule = { exports: {} };
  cache.set(absolute, compiledModule);
  const compiled = ts.transpileModule(readFileSync(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const require = name => name === "server-only" ? {} : name.startsWith("@/") ? load(`src/${name.slice(2)}.ts`) : nativeRequire(name);
  new Function("require", "module", "exports", compiled)(require, compiledModule, compiledModule.exports);
  return compiledModule.exports;
}

const { POST } = load("src/app/api/transcribe/route.ts");
const originalFetch = globalThis.fetch;
const originalKey = process.env.SARVAM_API_KEY;
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.SARVAM_API_KEY;
  else process.env.SARVAM_API_KEY = originalKey;
});

function wav(seconds = 1) {
  const data = Buffer.alloc(44 + Math.floor(seconds * 16000) * 2);
  data.write("RIFF"); data.writeUInt32LE(data.length - 8, 4); data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(16000, 24); data.writeUInt32LE(32000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(data.length - 44, 40);
  return new File([data], "test.wav", { type: "audio/wav" });
}
function request({ file = wav(), language = "unknown", duration = "1", origin } = {}) {
  const form = new FormData();
  form.set("file", file); form.set("language", language); form.set("duration", duration);
  return new Request("http://localhost:3000/api/transcribe", { method: "POST", body: form, ...(origin ? { headers: { origin } } : {}) });
}
function upstream(body, status = 200) {
  process.env.SARVAM_API_KEY = "test-secret-never-return";
  globalThis.fetch = async () => Response.json(body, { status });
}

test("validation prevents unsupported languages, invalid durations, mismatched files and cross-origin calls", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("must not call provider"); };
  for (const input of [
    { language: "fr-FR" }, { duration: "NaN" }, { duration: "0" }, { duration: "26" },
    { file: new File(["not audio"], "fake.wav", { type: "audio/wav" }) },
    { file: new File([], "empty.wav", { type: "audio/wav" }) },
    { file: new File(["text"], "text.txt", { type: "text/plain" }) },
    { origin: "https://another-site.example" },
  ]) assert.ok((await POST(request(input))).status >= 400);
  assert.equal(calls, 0);
});

test("checks actual WAV duration even when a client lies", async () => {
  const response = await POST(request({ file: wav(26), duration: "1" }));
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_AUDIO");
});

test("rejects malformed bodies and oversized streams without trusting Content-Length", async () => {
  const plain = await POST(new Request("http://localhost:3000/api/transcribe", { method: "POST", body: "bad" }));
  assert.equal(plain.status, 415);
  const invalid = await POST(new Request("http://localhost:3000/api/transcribe", { method: "POST", body: "bad", headers: { "content-type": "multipart/form-data; boundary=missing" } }));
  assert.equal(invalid.status, 400);
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(11 * 1024 * 1024)); controller.close(); } });
  const large = await POST(new Request("http://localhost:3000/api/transcribe", { method: "POST", duplex: "half", body: stream, headers: { "content-type": "multipart/form-data; boundary=test" } }));
  assert.equal(large.status, 413);
});

test("missing key returns configuration error without invoking Sarvam", async () => {
  delete process.env.SARVAM_API_KEY;
  const response = await POST(request());
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, "NOT_CONFIGURED");
});

test("normalizes MediaRecorder MIME parameters without changing audio bytes", async () => {
  process.env.SARVAM_API_KEY = "test-secret-never-return";
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
  globalThis.fetch = async (_url, options) => {
    const file = options.body.get("file");
    assert.equal(file.type, "audio/webm");
    assert.equal(file.name, "answer.webm");
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
    return Response.json({ transcript: "Provider test fixture", language_code: null });
  };
  const response = await POST(request({ file: new File([bytes], "private-name.webm", { type: "audio/webm;codecs=opus" }) }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.languageCode, null);
});

for (const [language, mode] of [["unknown", "codemix"], ["hi-IN", "codemix"], ["gu-IN", "codemix"], ["bn-IN", "codemix"], ["ta-IN", "codemix"], ["en-IN", "transcribe"]]) {
  test(`sends verified multipart contract for ${language}`, async () => {
    process.env.SARVAM_API_KEY = "test-secret-never-return";
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "https://api.sarvam.ai/speech-to-text");
      assert.equal(options.headers["api-subscription-key"], process.env.SARVAM_API_KEY);
      assert.equal(options.headers["Content-Type"], undefined);
      assert.equal(options.body.get("model"), "saaras:v4");
      assert.equal(options.body.get("mode"), mode);
      assert.equal(options.body.get("language_code"), language);
      assert.ok(options.body.get("file") instanceof File);
      assert.equal(options.cache, "no-store");
      return Response.json({ transcript: "Provider test fixture", language_code: language === "unknown" ? "gu-IN" : language, request_id: "test-request" });
    };
    const response = await POST(request({ language }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.equal(body.data.transcript, "Provider test fixture");
    assert.ok(!JSON.stringify(body).includes(process.env.SARVAM_API_KEY));
  });
}

for (const [status, code] of [[403, "INVALID_API_KEY"], [429, "RATE_LIMIT"], [402, "QUOTA_EXCEEDED"], [400, "INVALID_AUDIO"], [500, "SERVER_ERROR"]]) {
  test(`maps upstream ${status} safely`, async () => {
    upstream({ error: "secret provider details" }, status);
    const response = await POST(request());
    const body = await response.json();
    assert.equal(body.error.code, code);
    assert.ok(!JSON.stringify(body).includes("secret"));
  });
}

test("empty speech, malformed success, network failure and timeout are recoverable errors", async () => {
  upstream({ transcript: "   ", language_code: null });
  assert.equal((await (await POST(request())).json()).error.code, "EMPTY_SPEECH");
  upstream({ unexpected: true });
  assert.equal((await (await POST(request())).json()).error.code, "SERVER_ERROR");
  globalThis.fetch = async () => new Response("not-json", { status: 200 });
  assert.equal((await (await POST(request())).json()).error.code, "SERVER_ERROR");
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  assert.equal((await (await POST(request())).json()).error.code, "NETWORK_ERROR");
  globalThis.fetch = async () => { throw new DOMException("timeout", "TimeoutError"); };
  assert.equal((await (await POST(request())).json()).error.code, "TIMEOUT");
});
