// Paid integration check. Uses an existing, unexpired local study session.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { studySample } from "./study-sample.mjs";
if (!process.argv.includes("--live")) throw new Error("Pass --live to call the real Sarvam APIs.");
const { token, data } = JSON.parse(readFileSync(".verification/study-session.json", "utf8"));
const base = "http://localhost:3001";
const report = { startedAt: new Date().toISOString(), simulated: false, checks: [], sessionId: data.id };
async function post(route, body) {
  const response = await fetch(base + route, { method: "POST", headers: { "Content-Type": "application/json", "x-study-token": token }, body: JSON.stringify(body), signal: AbortSignal.timeout(135000) });
  const result = response.headers.get("content-type")?.startsWith("audio/") ? await response.arrayBuffer() : await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  return result;
}
try {
  const available = await fetch(base + "/api/study", { headers: { "x-study-token": token } });
  assert.equal(available.status, 200, "Saved session expired; create another before running --live.");
  const original = data.questions[1];
  const first = (await post("/api/evaluate", { questionId: original.id, transcript: "Xylem carries water upward from roots to leaves." })).data;
  report.first = { score: first.score, weakest: [...first.concepts].sort((a,b) => a.earnedMarks / a.maximumMarks - b.earnedMarks / b.maximumMarks)[0].name };
  report.checks.push("Real initial Sarvam assessment stored in study session");
  const lesson = (await post("/api/study/adaptive", { questionId: original.id, action: "teach" })).lesson;
  assert.ok(lesson.sourceQuote.length > 10); report.checks.push("Real grounded Teach Me lesson with source quote");
  const translated = await post("/api/study/adaptive", { questionId: original.id, action: "translate", language: "hi-IN" });
  assert.ok(translated.translation.length > 0); report.checks.push("Real Sarvam Translate Hindi explanation");
  try { const audio = await post("/api/study/adaptive", { questionId: original.id, action: "listen", language: "hi-IN" }); writeFileSync(".verification/phase5-explanation.wav", Buffer.from(audio)); report.audioBytes = audio.byteLength; report.checks.push("Real Bulbul explanation WAV"); }
  catch (error) { report.audioFailure = error.message; }
  const follow = (await post("/api/study/adaptive", { questionId: original.id, action: "followup" })).question;
  assert.notEqual(follow.prompt, original.prompt); report.checks.push("Real differently worded follow-up generated and frozen");
  const second = (await post("/api/evaluate", { questionId: follow.id, transcript: studySample.notes })).data;
  assert.deepEqual(first.concepts.map(c => [c.conceptId,c.maximumMarks]), second.concepts.map(c => [c.conceptId,c.maximumMarks]));
  report.second = { score: second.score, comparableCriteria: true }; report.checks.push("Real follow-up assessment under compatible rubric");
  const repeated = (await post("/api/study/adaptive", { questionId: original.id, action: "followup" })).question;
  assert.equal(repeated.id, follow.id); report.checks.push("Duplicate follow-up request recovered without new generation");
} catch (error) { report.failure = error.message; process.exitCode = 1; }
finally { report.completedAt = new Date().toISOString(); writeFileSync("reports/phase5-live-results.json", JSON.stringify(report, null, 2)); console.log(JSON.stringify({ checks: report.checks, failure: report.failure })); }
