import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createFollowUp, createLesson, translateLesson } from "@/lib/adaptive-learning";
import { readStudySession, updateStudySession, publicSession } from "@/lib/study-store";
import { inspectAudio } from "@/lib/audio-validation";

export const maxDuration = 75;
const schema = z.strictObject({ questionId: z.string().min(1).max(100), action: z.enum(["teach", "translate", "followup", "listen"]), language: z.enum(["en-IN", "hi-IN", "gu-IN", "bn-IN", "ta-IN"]).optional() });
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
let start = 0, paid = 0;
const audioCache = new Map<string, Uint8Array<ArrayBuffer>>();
const audioInFlight = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
function budget() { if (Date.now() - start >= 3600_000) { start = Date.now(); paid = 0; } if (paid >= 16) throw new Error("Hourly adaptive-learning limit reached. Try later."); paid++; }
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") return json({ error: { message: "Use this application for adaptive learning." } }, 403);
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || Number(request.headers.get("content-length")) > 1024) return json({ error: { message: "Invalid learning request." } }, 400);
    if (!request.body) return json({ error: { message: "Learning request is required." } }, 400);
    const reader = request.body.getReader(); const parts: Uint8Array<ArrayBuffer>[] = []; let size = 0;
    try { while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 1024) { await reader.cancel(); return json({ error: { message: "Learning request is too large." } }, 413); } parts.push(new Uint8Array(value)); } } finally { reader.releaseLock(); }
    const raw = await new Blob(parts).text();
    const body = schema.parse(JSON.parse(raw));
    const token = request.headers.get("x-study-token") ?? "";
    const session = await readStudySession(token);
    const question = session.questions.find(q => q.id === body.questionId);
    if (!question) return json({ error: { message: "Question access denied." } }, 403);
    const assessment = session.assessments?.[question.id]?.evaluation;
    if (!assessment) return json({ error: { message: "Assess this answer before adaptive learning." } }, 409);
    if (body.action === "teach") {
      const lesson = await updateStudySession(token, async current => {
        current.lessons ??= {};
        if (!current.lessons![question.id]) { budget(); current.lessons![question.id] = await createLesson(question, assessment, budget); }
        return current.lessons![question.id];
      });
      return json({ lesson, sourceReferences: question.sourceReferences });
    }
    if (body.action === "translate") {
      const target = body.language;
      if (target !== "hi-IN" && target !== "gu-IN" && target !== "bn-IN" && target !== "ta-IN") return json({ error: { message: "Choose a supported regional language for translation." } }, 400);
      const lesson = await updateStudySession(token, async current => {
        const saved = current.lessons?.[question.id];
        if (!saved) throw new Error("Open Teach Me Mode first.");
        saved.translations ??= {};
        if (!saved.translations[target]) { budget(); saved.translations[target] = await translateLesson(saved.simple, target); }
        return saved;
      });
      return json({ translation: lesson.translations?.[target], language: target });
    }
    if (body.action === "followup") {
      if (question.baseQuestionId) return json({ error: { message: "This follow-up is the end of this learning loop." } }, 409);
      const followUp = await updateStudySession(token, async current => {
        current.followUps ??= {};
        const existing = current.questions.find(q => q.id === current.followUps?.[question.id]);
        if (existing) return existing;
        budget();
        const generated = await createFollowUp(question, assessment, current.language, budget);
        const next = { ...question, id: `gen-${randomUUID()}-1`, prompt: generated.prompt, canonicalQuestion: generated.canonicalQuestion, baseQuestionId: question.id };
        current.questions.push(next); current.followUps![question.id] = next.id;
        return next;
      });
      return json({ question: publicSession({ ...session, questions: [followUp] }).questions[0] });
    }
    const lesson = session.lessons?.[question.id];
    if (!lesson) return json({ error: { message: "Open Teach Me Mode first." } }, 409);
    const speechLanguage = body.language ?? session.language;
    const text = speechLanguage === "en-IN" ? lesson.simple : lesson.translations?.[speechLanguage];
    if (!text) return json({ error: { message: "Translate the explanation before listening." } }, 409);
    const key = process.env.SARVAM_API_KEY?.trim(); if (!key) throw new Error("Sarvam is not configured on the server.");
    const cacheKey = `${session.id}:${question.id}:${speechLanguage}:${text}`;
    let audio = audioCache.get(cacheKey);
    if (!audio) {
      let pending = audioInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
      budget();
      const response = await fetch("https://api.sarvam.ai/text-to-speech", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(35_000), headers: { "Content-Type": "application/json", "api-subscription-key": key }, body: JSON.stringify({ text, language_code: speechLanguage, model: "bulbul:v4-flash", speaker: "aparna_en_edtech", pace: 0.95, temperature: 0.3, speech_sample_rate: 24000, output_audio_codec: "wav", enable_preprocessing: false }) });
      if (!response.ok) { await response.body?.cancel(); throw new Error("Explanation audio is unavailable."); }
      const result = await response.json();
      const encoded = z.object({ audios: z.array(z.string().max(6_000_000)).length(1) }).parse(result).audios[0];
      const bytes = new Uint8Array(Buffer.from(encoded, "base64"));
      if (bytes.length > 4_000_000 || bytes.length < 44 || Buffer.from(bytes).toString("ascii", 0, 4) !== "RIFF") throw new Error("Explanation audio was invalid.");
      const checked = await inspectAudio(new File([bytes], "lesson.wav", { type: "audio/wav" }));
      if (!checked.valid || !checked.duration || checked.duration > 90) throw new Error("Explanation audio was invalid.");
      if (audioCache.size >= 12) audioCache.delete(audioCache.keys().next().value!);
      audioCache.set(cacheKey, bytes);
      return bytes;
        })();
        audioInFlight.set(cacheKey, pending);
      }
      try { audio = await pending; } finally { if (audioInFlight.get(cacheKey) === pending) audioInFlight.delete(cacheKey); }
    }
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    const message = error instanceof Error && /^(Sarvam |Open Teach|Hourly |Explanation audio|Learning |Follow-up wording)/.test(error.message) ? error.message : "Adaptive learning is unavailable. Your assessment is unchanged.";
    return json({ error: { message } }, 502);
  }
}
