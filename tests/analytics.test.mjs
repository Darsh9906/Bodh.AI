import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";
const nr = createRequire(import.meta.url), cache = new Map();
function load(file) { const absolute = path.resolve(file); if (cache.has(absolute)) return cache.get(absolute).exports; const m = { exports: {} }; cache.set(absolute, m); const source = ts.transpileModule(readFileSync(absolute, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; new Function("require", "module", "exports", source)(name => name.startsWith("@/") ? load(`src/${name.slice(2)}.ts`) : nr(name), m, m.exports); return m.exports; }
const { buildLearningAnalytics } = load("src/lib/learning-analytics.ts");
const { recordStudySession, readSessionHistory, clearSessionHistory, SESSION_HISTORY_KEY } = load("src/lib/session-history.ts");
const { persistAttempt, readAttempts, clearAttempts } = load("src/lib/attempt-storage.ts");
function storage() { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key), key: index => [...values.keys()][index] ?? null, get length() { return values.size; } }; }
const original = `gen-${crypto.randomUUID()}-1`, followup = `gen-${crypto.randomUUID()}-1`;
const session = { id: crypto.randomUUID(), expiresAt: Date.now() + 86400000, language: "en-IN", questions: [
  { id: original, prompt: "How do stomata balance gas exchange and water loss?", subject: "Biology", topic: "Plant gas exchange", sourceReferences: ["Notes page 2"] },
  { id: followup, prompt: "What happens when leaf pores stay open during drought?", subject: "Biology", topic: "Plant gas exchange", baseQuestionId: original, sourceReferences: ["Notes page 2"] },
] };
function attempt(questionId, classifications, assisted, time, confidence = "somewhat-confident", criterionNames = ["Gas exchange", "Water conservation"]) {
  const multiplier = { correct: 1, mostly_correct: .75, partial: .5, minimal: .25, missing: 0, incorrect: 0 };
  const concepts = classifications.map((classification, index) => ({ conceptId: `criterion-${index+1}`, name: criterionNames[index], maximumMarks: 50, earnedMarks: 50 * multiplier[classification], classification, studentEvidence: classification === "missing" ? null : "answer", explanation: "Assessment feedback", missingUnderstanding: classification === "correct" ? null : "Explain the relationship", misconception: null, referenceEvidence: "reference", needsReview: false, isMisconception: classification === "incorrect" }));
  const score = concepts.reduce((sum, c) => sum + c.earnedMarks, 0);
  return { version: 2, originalTranscript: "answer", transcript: "answer", questionId, subject: "Biology", topic: "Plant gas exchange", assisted, confidence, selectedLanguage: "en-IN", detectedLanguage: "en-IN", durationSeconds: 4, evaluation: { id: crypto.randomUUID(), questionId, evaluatedAt: new Date(time).toISOString(), model: "sarvam-105b", rubricVersion: "generated-v1", score, concepts, strengths: [], knowledgeGaps: [], misconceptions: [], overallFeedback: "Review feedback", suggestedFollowUpQuestion: "Why?" } };
}
test("new learner has honest empty states", () => { const a = buildLearningAnalytics([], []); assert.equal(a.averageScore, null); assert.equal(a.completedSessions.length, 0); assert.equal(a.recommendations.length, 0); assert.equal(a.comparisons.length, 0); });
test("session index records public metadata, recovers follow-up, and clears", () => { const store = storage(); const initial = { ...session, questions: session.questions.slice(0,1) }; recordStudySession(store, initial); recordStudySession(store, session); assert.equal(readSessionHistory(store).length, 1); assert.equal(readSessionHistory(store)[0].questions.length, 2); assert.ok(!store.getItem(SESSION_HISTORY_KEY).includes("token")); assert.throws(() => recordStudySession(store, { ...session, questions: [{ ...session.questions[0], prompt: "Changed" }] })); clearSessionHistory(store); assert.equal(readSessionHistory(store).length, 0); });
test("completed sessions, concept gaps, assistance and compatible progress use saved attempts", () => {
  const store = storage(); recordStudySession(store, session);
  const now = Date.now();
  const first = attempt(original, ["partial", "missing"], false, now - 2000, "very-confident");
  const second = attempt(followup, ["correct", "mostly_correct"], true, now - 1000);
  persistAttempt(store, first); persistAttempt(store, second);
  const a = buildLearningAnalytics(readAttempts(store), readSessionHistory(store));
  assert.equal(a.completedSessions.length, 1); assert.equal(a.completedSessions[0].score, first.evaluation.score);
  assert.equal(a.averageScore, 56.3); assert.equal(a.independent.count, 1); assert.equal(a.assisted.count, 1);
  assert.equal(a.comparisons.length, 1); assert.equal(a.comparisons[0].kind, "assisted"); assert.equal(a.comparisons[0].difference, 62.5);
  assert.equal(a.gaps[0].name, "Water conservation"); assert.equal(a.recommendations[0].sourceReferences[0], "Notes page 2");
  assert.equal(a.highConfidenceGaps, 1);
  clearAttempts(store); clearSessionHistory(store); assert.equal(buildLearningAnalytics(readAttempts(store), readSessionHistory(store)).averageScore, null);
});
test("rubric changes prevent false improvement and incomplete sessions stay incomplete", () => {
  const store = storage(); recordStudySession(store, session);
  const first = attempt(original, ["partial", "missing"], false, Date.now() - 2000);
  const changed = attempt(followup, ["correct", "correct"], false, Date.now() - 1000, "unsure", ["Different concept", "Water conservation"]);
  const a = buildLearningAnalytics([first, changed], readSessionHistory(store));
  assert.equal(a.comparisons.length, 0);
  assert.equal(a.completedSessions.length, 1);
  const empty = buildLearningAnalytics([], readSessionHistory(store)); assert.equal(empty.completedSessions.length, 0); assert.equal(empty.sessionViews[0].assessed, 0);
});
