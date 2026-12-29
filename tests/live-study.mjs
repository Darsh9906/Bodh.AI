// Paid, explicit opt-in. Real production routes; no provider mocks.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { studySample } from "./study-sample.mjs";
if (!process.argv.includes("--live")) throw new Error("Pass --live for real generation, speech, transcription and evaluation.");
const base = "http://localhost:3001";
const report = { startedAt: new Date().toISOString(), simulated: false, checks: [] };
mkdirSync(".verification", { recursive: true });
async function post(route, body, token, extra = {}) {
  const response = await fetch(base + route, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "x-study-token": token } : {}), ...extra }, body: JSON.stringify(body), signal: AbortSignal.timeout(130000) });
  return response;
}
try {
  const id = crypto.randomUUID();
  const resumed = process.argv.includes("--resume");
  const response = resumed ? null : await post("/api/study", studySample, null, { "idempotency-key": id });
  const payload = resumed ? JSON.parse(readFileSync(".verification/study-session.json", "utf8")) : await response.json();
  if (response) assert.equal(response.status, 200, JSON.stringify(payload));
  const { data, token } = payload;
  assert.equal(data.questions.length, 3);
  assert.ok(!JSON.stringify(data).includes("referenceExplanation"));
  report.sessionId = data.id; report.questions = data.questions;
  report.checks.push(resumed ? "Recovered prior real 105B session for verification" : "Real 105B generation, three public questions without rubrics");
  writeFileSync(".verification/study-session.json", JSON.stringify(payload));
  if (!resumed) {
    const repeated = await (await post("/api/study", studySample, null, { "idempotency-key": id })).json();
    assert.equal(repeated.token, token); report.checks.push("Identical request recovers same session");
  }
  const questionId = data.questions[0].id;
  const denied = await post("/api/evaluate", { questionId, transcript: "answer" });
  assert.equal(denied.status, 403); report.checks.push("Generated evaluation requires session access");
  const speech = await post("/api/speak", { questionId, language: data.language }, token);
  assert.equal(speech.status, 200, await (speech.status !== 200 ? speech.text() : Promise.resolve("")));
  const wav = Buffer.from(await speech.arrayBuffer());
  writeFileSync(".verification/study-question.wav", wav);
  report.speechBytes = wav.length; report.checks.push("Real Bulbul generated-question WAV");
  // Re-transcribe the generated question to verify Saaras compatibility, not answer quality.
  const duration = wav.length / 48000;
  const form = new FormData(); form.append("file", new Blob([wav], { type: "audio/wav" }), "question.wav"); form.append("language", "en-IN"); form.append("duration", String(duration));
  const transcribed = await fetch(base + "/api/transcribe", { method: "POST", body: form });
  const transcription = await transcribed.json(); assert.equal(transcribed.status, 200, JSON.stringify(transcription));
  report.transcribedQuestion = transcription.data.transcript; report.checks.push("Real Saaras transcription of generated question audio (not a student recording)");
  report.evaluations = [];
  for (const q of data.questions) {
    const evaluated = await post("/api/evaluate", { questionId: q.id, transcript: studySample.notes }, token);
    const result = await evaluated.json(); assert.equal(evaluated.status, 200, JSON.stringify(result));
    assert.equal(result.data.rubricVersion, "generated-v1");
    assert.equal(result.data.concepts.reduce((s,c) => s + c.maximumMarks, 0), 100);
    report.evaluations.push(result.data);
  }
  report.checks.push("Three real evaluations against generated immutable criteria");
} catch (error) { report.failure = error.message; process.exitCode = 1; }
finally { report.completedAt = new Date().toISOString(); writeFileSync("reports/phase4a-live-results.json", JSON.stringify(report, null, 2)); console.log(JSON.stringify({ checks: report.checks, failure: report.failure })); }
