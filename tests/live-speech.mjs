// Explicit paid integration check against a running application. No mocked responses.
// Start production with npm run start -- --port 3001, then:
// node tests/live-speech.mjs --live
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

if (!process.argv.includes("--live")) throw new Error("Pass --live to authorize up to three real Bulbul generations.");
const base = process.argv.find(arg => arg.startsWith("--base="))?.slice(7) ?? "http://localhost:3001";
const report = { startedAt: new Date().toISOString(), base, simulated: false, runs: [] };
mkdirSync("reports", { recursive: true });
mkdirSync(".verification", { recursive: true });
const speak = language => fetch(`${base}/api/speak`, {
  method: "POST", headers: { "Content-Type": "application/json", Origin: new URL(base).origin },
  body: JSON.stringify({ questionId: "ann-backpropagation-01", language }),
  signal: AbortSignal.timeout(55_000),
});
try {
  for (const language of ["en-IN", "gu-IN", "hi-IN"]) {
    const started = Date.now();
    const response = await speak(language);
    const run = { language, status: response.status, durationMs: Date.now() - started, model: response.headers.get("x-speech-model") };
    report.runs.push(run);
    if (!response.ok) {
      const payload = await response.json();
      run.error = payload.error;
      process.exitCode = 1;
      continue;
    }
    assert.equal(response.headers.get("content-type"), "audio/wav");
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
    let byteRate = 0, dataBytes = 0;
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const size = bytes.readUInt32LE(offset + 4);
      assert.ok(offset + 8 + size <= bytes.length);
      const tag = bytes.toString("ascii", offset, offset + 4);
      if (tag === "fmt ") { run.sampleRate = bytes.readUInt32LE(offset + 12); byteRate = bytes.readUInt32LE(offset + 16); }
      if (tag === "data") dataBytes += size;
      offset += 8 + size + size % 2;
    }
    run.audioSeconds = dataBytes / byteRate;
    assert.ok(run.audioSeconds > 0 && run.audioSeconds <= 35);
    assert.equal(run.sampleRate, 24000);
    run.bytes = bytes.length;
    run.sha256 = createHash("sha256").update(bytes).digest("hex");
    writeFileSync(`.verification/bulbul-${language}.wav`, bytes);
    const replayStarted = Date.now();
    const replay = await speak(language);
    assert.equal(replay.status, 200);
    assert.deepEqual(Buffer.from(await replay.arrayBuffer()), bytes);
    run.repeatMs = Date.now() - replayStarted;
    run.repeatIdentical = true;
    console.log(JSON.stringify(run));
  }
  assert.equal((await speak("fr-FR")).status, 400);
  report.unsupportedLanguageRejected = true;
} finally {
  report.completedAt = new Date().toISOString();
  writeFileSync("reports/phase3-live-results.json", JSON.stringify(report, null, 2) + "\n");
}
