import { createHash } from "node:crypto";
import { evaluateAnswer, EvaluationError } from "@/lib/evaluation";
import { evaluationRequestSchema } from "@/lib/evaluation-schema";
import { resolveStudyQuestion, readStudySession, updateStudySession } from "@/lib/study-store";
import { getQuestion } from "@/lib/questions";
import type { EvaluationResponse } from "@/types/viva";

export const maxDuration = 75;
const MAX_BODY_BYTES = 96 * 1024;
const json = (body: EvaluationResponse, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const inFlight = new Set<string>();
let windowStart = Date.now();
let requests = 0;
export async function POST(request: Request) {
  let fingerprint: string | undefined;
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) throw new EvaluationError("INVALID_REQUEST", "Submit answers from this application.", 403);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new EvaluationError("INVALID_REQUEST", "Send the answer as JSON.", 415);
    if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) throw new EvaluationError("INVALID_REQUEST", "The answer is too large.", 413);
    if (!request.body) throw new EvaluationError("INVALID_REQUEST", "An answer is required.", 400);
    const reader = request.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let length = 0;
    let readTimedOut = false;
    const readTimer = setTimeout(() => { readTimedOut = true; void reader.cancel().catch(() => {}); }, 10_000);
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (readTimedOut) throw new EvaluationError("TIMEOUT", "Reading the answer timed out. Please retry.", 408);
        if (done) break;
        length += value.byteLength;
        if (length > MAX_BODY_BYTES) { await reader.cancel(); throw new EvaluationError("INVALID_REQUEST", "The answer is too large.", 413); }
        chunks.push(new Uint8Array(value));
      }
    } finally { clearTimeout(readTimer); reader.releaseLock(); }
    let body: unknown;
    try { body = JSON.parse(await new Blob(chunks).text()); }
    catch { throw new EvaluationError("INVALID_REQUEST", "The evaluation request is not valid JSON.", 400); }
    const parsed = evaluationRequestSchema.safeParse(body);
    if (!parsed.success) throw new EvaluationError("INVALID_REQUEST", "Provide a supported question and a non-empty answer of at most 12,000 characters.", 400);
    let question = getQuestion(parsed.data.questionId);
    if (!question) {
      try { question = (await resolveStudyQuestion(parsed.data.questionId, request.headers.get("x-study-token") ?? "")).question; }
      catch { throw new EvaluationError("INVALID_REQUEST", "Session unavailable or question access denied.", 403); }
    }
    fingerprint = createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
    const studyToken = request.headers.get("x-study-token");
    if (question.source === "generated" && studyToken) {
      const existing = (await readStudySession(studyToken)).assessments?.[parsed.data.questionId];
      if (existing?.transcriptHash === fingerprint) return json({ data: existing.evaluation });
    }
    if (inFlight.has(fingerprint)) { fingerprint = undefined; throw new EvaluationError("RATE_LIMIT", "This answer is already being evaluated. Wait for the current request.", 409); }
    if (Date.now() - windowStart >= 60_000) { windowStart = Date.now(); requests = 0; }
    if (requests >= 12 || inFlight.size >= 3) { fingerprint = undefined; throw new EvaluationError("RATE_LIMIT", "Evaluation is busy. Wait a minute and retry.", 429); }
    requests++;
    inFlight.add(fingerprint);
    const evaluation = await evaluateAnswer(question, parsed.data.transcript, request.signal);
    if (question.source === "generated" && studyToken) {
      const hash = fingerprint;
      await updateStudySession(studyToken, session => {
        session.assessments ??= {};
        session.assessments[question.id] = { transcriptHash: hash!, evaluation };
      });
    }
    return json({ data: evaluation });
  } catch (error) {
    if (error instanceof EvaluationError) return json({ error: { code: error.code, message: error.message } }, error.status);
    return json({ error: { code: "SERVER_ERROR", message: "Evaluation could not be completed. Your answer has not been changed." } }, 500);
  } finally { if (fingerprint) inFlight.delete(fingerprint); }
}
