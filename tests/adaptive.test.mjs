import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { after, afterEach, test } from "node:test";
import ts from "typescript";

const directory = mkdtempSync(path.join(tmpdir(), "bodh-adaptive-"));
process.env.BODH_SESSION_DIR = directory;
const nr = createRequire(import.meta.url), cache = new Map();
function load(file) {
  const absolute = path.resolve(file); if (cache.has(absolute)) return cache.get(absolute).exports;
  const m = { exports: {} }; cache.set(absolute, m);
  const source = ts.transpileModule(readFileSync(absolute, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", source)(name => name === "server-only" ? {} : name.startsWith("@/") ? load(`src/${name.slice(2)}.ts`) : nr(name), m, m.exports);
  return m.exports;
}
const { createStudySession, updateStudySession, readStudySession } = load("src/lib/study-store.ts");
const { POST } = load("src/app/api/study/adaptive/route.ts");
const { POST: assess } = load("src/app/api/evaluate/route.ts");
const { weakestConcept } = load("src/lib/adaptive-learning.ts");
const originalFetch = fetch, originalKey = process.env.SARVAM_API_KEY;
afterEach(() => { globalThis.fetch = originalFetch; if (originalKey === undefined) delete process.env.SARVAM_API_KEY; else process.env.SARVAM_API_KEY = originalKey; });
after(() => rmSync(directory, { recursive: true, force: true }));
const quote = "Stomata allow carbon dioxide into leaves while water vapour escapes, so plants balance gas exchange and water conservation.";
const criterion = n => ({ conceptId: `criterion-${n}`, name: `Concept ${n}`, description: `Concept ${n}`, maximumMarks: 50, expectedUnderstanding: quote, referenceExplanation: quote, commonMisconceptions: ["Confusion"], classificationAnchors: { correct: "yes", mostly_correct: "yes", partial: "yes", minimal: "yes" } });
const question = { id: `gen-${crypto.randomUUID()}-1`, subject: "Biology", topic: "Stomata", difficulty: "Intermediate", prompt: "Explain the trade-off in opening stomata.", canonicalQuestion: "Explain the trade-off in opening stomata.", source: "generated", sourceReferences: ["User-provided notes"], referenceExplanation: quote, sources: [{ blockId: "b1", excerpt: quote }], rubric: [criterion(1), criterion(2)], rubricVersion: "generated-v1" };
const evaluation = { id: crypto.randomUUID(), questionId: question.id, evaluatedAt: new Date().toISOString(), model: "sarvam-105b", rubricVersion: "generated-v1", score: 50, concepts: [{ conceptId: "criterion-1", name: "Concept 1", maximumMarks: 50, earnedMarks: 10 }, { conceptId: "criterion-2", name: "Concept 2", maximumMarks: 50, earnedMarks: 40 }] };
function req(token, questionId, action, headers = {}, language) { return new Request("http://localhost/api/study/adaptive", { method: "POST", headers: { "content-type": "application/json", "x-study-token": token, ...headers }, body: JSON.stringify({ questionId, action, ...(language ? { language } : {}) }) }); }
function model(data) { return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(data) } }] }); }

test("adaptive learning chooses weakest compatible concept and enforces ownership", async () => {
  assert.equal(weakestConcept(question, evaluation).criterion.conceptId, "criterion-1");
  const { token } = await createStudySession("en-IN", [question]);
  let calls = 0; globalThis.fetch = () => { calls++; throw new Error("paid call forbidden"); };
  assert.equal((await POST(req(token, question.id, "teach"))).status, 409);
  assert.equal((await POST(req("f".repeat(64), question.id, "teach"))).status, 502);
  assert.equal((await POST(req(token, question.id, "teach", { origin: "https://evil.example" }))).status, 403);
  assert.equal(calls, 0);
});

test("teach, translation, follow-up and duplicate recovery retain source and rubric", async () => {
  process.env.SARVAM_API_KEY = "fixture-key";
  const { token } = await createStudySession("hi-IN", [question]);
  await updateStudySession(token, session => { session.assessments = { [question.id]: { transcriptHash: "abc", evaluation } }; });
  let lessonCalls = 0, followCalls = 0, translationCalls = 0;
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.endsWith("/translate")) { translationCalls++; assert.equal(body.model, "sarvam-translate:v1"); assert.equal(body.source_language_code, "en-IN"); assert.ok(["hi-IN", "bn-IN", "ta-IN"].includes(body.target_language_code)); return Response.json({ translated_text: "रंध्र गैस विनिमय में मदद करते हैं।", source_language_code: "en-IN" }); }
    if (body.messages[0].content.startsWith("Teach")) { lessonCalls++; return model({ simple: "Stomata let carbon dioxide in while water leaves as vapour.", example: "An open window admits fresh air but also lets warmth escape.", hint: "Consider what enters and what leaves.", sourceQuote: quote }); }
    followCalls++; return model({ prompt: "रंध्र खुलने से पानी और गैसों का संतुलन कैसे बदलता है?", canonicalQuestion: "How does opening stomata change the balance of gas entry and water loss?" });
  };
  const taught = await POST(req(token, question.id, "teach")); assert.equal(taught.status, 200);
  assert.equal((await taught.json()).lesson.sourceQuote, quote);
  assert.equal((await POST(req(token, question.id, "teach"))).status, 200);
  assert.equal((await POST(req(token, question.id, "translate", {}, "hi-IN"))).status, 200);
  assert.equal((await POST(req(token, question.id, "translate", {}, "hi-IN"))).status, 200);
  assert.equal((await POST(req(token, question.id, "translate", {}, "bn-IN"))).status, 200);
  assert.equal((await POST(req(token, question.id, "translate", {}, "ta-IN"))).status, 200);
  const response = await POST(req(token, question.id, "followup")); assert.equal(response.status, 200);
  const follow = (await response.json()).question;
  assert.equal((await POST(req(token, question.id, "followup"))).status, 200);
  const stored = await readStudySession(token);
  assert.deepEqual(stored.questions[1].rubric, stored.questions[0].rubric);
  assert.deepEqual(stored.questions[1].sourceReferences, stored.questions[0].sourceReferences);
  assert.equal(stored.questions[1].baseQuestionId, question.id);
  assert.equal((await POST(req(token, follow.id, "followup"))).status, 409);
  assert.equal(lessonCalls, 1); assert.equal(translationCalls, 3); assert.equal(followCalls, 1);
});

test("fabricated lesson source and unchanged follow-up fail closed", async () => {
  process.env.SARVAM_API_KEY = "fixture-key";
  const { token } = await createStudySession("en-IN", [question]);
  await updateStudySession(token, session => { session.assessments = { [question.id]: { transcriptHash: "abc", evaluation } }; });
  globalThis.fetch = async () => model({ simple: "This explanation is long enough to pass validation.", example: "An everyday example is a window opening for fresh air.", hint: "Think about exchange.", sourceQuote: "Invented source material" });
  assert.equal((await POST(req(token, question.id, "teach"))).status, 502);
  assert.equal((await readStudySession(token)).lessons?.[question.id], undefined);
  globalThis.fetch = async () => model({ prompt: question.prompt, canonicalQuestion: question.canonicalQuestion });
  assert.equal((await POST(req(token, question.id, "followup"))).status, 502);
  assert.equal((await readStudySession(token)).questions.length, 1);
});

test("full assess-teach-reassess loop uses verified evaluations and compatible rubrics", async () => {
  process.env.SARVAM_API_KEY = "fixture-key";
  const { token } = await createStudySession("en-IN", [question]);
  let evaluationCalls = 0;
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    const instruction = body.messages[0].content;
    if (instruction.startsWith("Teach")) return model({ simple: "Stomata let carbon dioxide enter leaves while water vapour leaves.", example: "An open window lets fresh air in but warmth can escape.", hint: "Think about two substances moving in opposite directions.", sourceQuote: quote });
    if (instruction.startsWith("Write a new short")) return model({ prompt: "Why can opening stomata help and harm a plant?", canonicalQuestion: "Why can opening stomata help and harm a plant?" });
    evaluationCalls++;
    const transcript = JSON.parse(body.messages[1].content).studentAnswer;
    const correct = evaluationCalls > 1;
    return model({ concepts: question.rubric.map((r, i) => ({ conceptId: r.conceptId, classification: correct || i === 1 ? "correct" : "partial", studentEvidence: transcript, explanation: "Checked against the supplied answer.", missingUnderstanding: correct ? null : "Explain water loss.", misconception: null, referenceEvidence: r.referenceExplanation, needsReview: false })), strengths: [], knowledgeGaps: [], misconceptions: [], overallFeedback: "Grounded feedback.", suggestedFollowUpQuestion: "What changes when the pores close?" });
  };
  const firstAnswer = { questionId: question.id, transcript: "Stomata allow gas exchange." };
  const initial = await assess(new Request("http://localhost/api/evaluate", { method: "POST", headers: { "content-type": "application/json", "x-study-token": token }, body: JSON.stringify(firstAnswer) }));
  assert.equal(initial.status, 200);
  const first = (await initial.json()).data;
  assert.equal(first.score, 75);
  assert.equal((await POST(req(token, question.id, "teach"))).status, 200);
  const next = (await (await POST(req(token, question.id, "followup"))).json()).question;
  assert.equal((await POST(req(token, next.id, "followup"))).status, 409);
  const second = await assess(new Request("http://localhost/api/evaluate", { method: "POST", headers: { "content-type": "application/json", "x-study-token": token }, body: JSON.stringify({ questionId: next.id, transcript: "Stomata let carbon dioxide in and water vapour out." }) }));
  assert.equal(second.status, 200);
  const improved = (await second.json()).data;
  assert.equal(improved.score, 100);
  assert.deepEqual(improved.concepts.map(c => [c.conceptId, c.maximumMarks]), first.concepts.map(c => [c.conceptId, c.maximumMarks]));
  assert.equal((await readStudySession(token)).assessments[next.id].evaluation.id, improved.id);
  const repeated = await assess(new Request("http://localhost/api/evaluate", { method: "POST", headers: { "content-type": "application/json", "x-study-token": token }, body: JSON.stringify({ questionId: next.id, transcript: "Stomata let carbon dioxide in and water vapour out." }) }));
  assert.equal((await repeated.json()).data.id, improved.id);
  assert.equal(evaluationCalls, 2);
});

test("Bulbul explanation playback is authorized, validated and deduplicated", async () => {
  process.env.SARVAM_API_KEY = "fixture-key";
  const { token } = await createStudySession("en-IN", [question]);
  await updateStudySession(token, session => { session.assessments = { [question.id]: { transcriptHash: "abc", evaluation } }; session.lessons = { [question.id]: { simple: "Stomata let carbon dioxide in while water vapour escapes.", example: "A window admits fresh air but lets heat escape.", hint: "Consider both directions.", sourceQuote: quote } }; });
  const wav = Buffer.alloc(48044); wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(48000, 40);
  let calls = 0;
  globalThis.fetch = async (url, options) => { calls++; assert.equal(url, "https://api.sarvam.ai/text-to-speech"); assert.equal(JSON.parse(options.body).text, "Stomata let carbon dioxide in while water vapour escapes."); await new Promise(resolve => setTimeout(resolve, 20)); return Response.json({ audios: [wav.toString("base64")] }); };
  const results = await Promise.all([POST(req(token, question.id, "listen")), POST(req(token, question.id, "listen"))]);
  assert.deepEqual(results.map(r => r.status), [200, 200]);
  assert.equal(calls, 1);
  assert.equal((await POST(req(token, question.id, "listen"))).status, 200);
  assert.equal(calls, 1);
  assert.equal((await POST(req("f".repeat(64), question.id, "listen"))).status, 502);
});
