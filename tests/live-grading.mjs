// Explicit opt-in paid integration experiment; never run by `npm test`.
// Loads the real TS service exactly like unit tests, but does NOT mock fetch.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import path from "node:path";
import ts from "typescript";
import { gradingSamples } from "./grading-samples.mjs";

if (!process.argv.includes("--live")) throw new Error("Use --live to authorize 27 real evaluation requests (up to 54 provider calls with bounded retries).");
const nativeRequire = createRequire(import.meta.url);
nativeRequire("@next/env").loadEnvConfig(process.cwd());
if (!process.env.SARVAM_API_KEY?.trim()) throw new Error("SARVAM_API_KEY is not configured.");
const cache = new Map();
function load(file) {
  const absolute = path.resolve(file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const compiledModule = { exports: {} };
  cache.set(absolute, compiledModule);
  const source = ts.transpileModule(readFileSync(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const require = name => name === "server-only" ? {} : name.startsWith("@/") ? load(`src/${name.slice(2)}.ts`) : nativeRequire(name);
  new Function("require", "module", "exports", source)(require, compiledModule, compiledModule.exports);
  return compiledModule.exports;
}
const { evaluateAnswer } = load("src/lib/evaluation.ts");
const { QUESTION } = load("src/lib/constants.ts");
const { RUBRIC_VERSION } = load("src/lib/grading-guidance.ts");
const out = process.argv.find(arg => arg.startsWith("--out="))?.slice(6) ?? "reports/grading-refinement-results.json";
if (existsSync(out)) throw new Error("Output already exists; use a new --out path to preserve previous observations.");
mkdirSync(path.dirname(out), { recursive: true });
const sourceHash = createHash("sha256");
for (const file of ["src/lib/evaluation.ts", "src/lib/grading-guidance.ts", "src/lib/evaluation-rubric.ts", "src/lib/scoring.ts", "tests/grading-samples.mjs"]) sourceHash.update(readFileSync(file));
const report = { startedAt: new Date().toISOString(), model: "sarvam-105b", temperature: 0, rubricVersion: RUBRIC_VERSION, sourceSHA256: sourceHash.digest("hex"), repetitions: 3, route: "real evaluateAnswer service; no HTTP route or response cache", runs: [] };
const realFetch = globalThis.fetch;
let calls = 0;
globalThis.fetch = async (...args) => { calls++; return realFetch(...args); };
try {
  // Round-robin sample/language order separates repeats in time; no rerun of failures.
  for (let repetition = 1; repetition <= 3; repetition++) {
    for (const input of gradingSamples) {
      calls = 0;
      const started = Date.now();
      let run;
      try {
        const evaluation = await evaluateAnswer(QUESTION, input.transcript);
        run = { ...input, repetition, succeeded: true, providerCalls: calls, durationMs: Date.now() - started, evaluation };
      } catch (error) {
        run = { ...input, repetition, succeeded: false, providerCalls: calls, durationMs: Date.now() - started, errorCode: typeof error.code === "string" ? error.code : "UNEXPECTED_FAILURE" };
      }
      report.runs.push(run);
      writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
      console.log(JSON.stringify({ sample: input.sample, language: input.language, repetition, succeeded: run.succeeded, score: run.evaluation?.score, classifications: run.evaluation?.concepts.map(c => `${c.conceptId}:${c.classification}`), providerCalls: calls, errorCode: run.errorCode }));
    }
  }
  report.completedAt = new Date().toISOString();
  report.summary = gradingSamples.map(input => {
    const runs = report.runs.filter(r => r.sample === input.sample && r.language === input.language);
    const success = runs.filter(r => r.succeeded);
    const scores = success.map(r => r.evaluation.score);
    return { sample: input.sample, language: input.language, successes: success.length, failures: runs.length - success.length, scores, mean: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null, min: scores.length ? Math.min(...scores) : null, max: scores.length ? Math.max(...scores) : null };
  });
  writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report.summary, null, 2));
} finally { globalThis.fetch = realFetch; }
