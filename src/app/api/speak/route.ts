import { speakQuestion, SpeechError } from "@/lib/speech";
import { speakRequestSchema } from "@/lib/question-speech";

export const maxDuration = 50;
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") throw new SpeechError("INVALID_REQUEST", "Request question audio from this application.", 403);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new SpeechError("INVALID_REQUEST", "Send the question ID and language as JSON.", 415);
    if (Number(request.headers.get("content-length")) > 4096) throw new SpeechError("INVALID_REQUEST", "The voice request is too large.", 413);
    if (!request.body) throw new SpeechError("INVALID_REQUEST", "A voice request is required.", 400);
    const reader = request.body.getReader();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; void reader.cancel().catch(() => {}); }, 8_000);
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (timedOut) throw new SpeechError("TIMEOUT", "Reading the voice request timed out.", 408);
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { await reader.cancel(); throw new SpeechError("INVALID_REQUEST", "The voice request is too large.", 413); }
        chunks.push(new Uint8Array(value));
      }
    } finally { clearTimeout(timer); reader.releaseLock(); }
    let body: unknown;
    try { body = JSON.parse(await new Blob(chunks).text()); }
    catch { throw new SpeechError("INVALID_REQUEST", "The voice request is not valid JSON.", 400); }
    const parsed = speakRequestSchema.safeParse(body);
    if (!parsed.success) throw new SpeechError("INVALID_REQUEST", "Choose the current question and English, Gujarati or Hindi. Custom text is not accepted.", 400);
    const audio = await speakQuestion(parsed.data.questionId, parsed.data.language, request.headers.get("x-study-token") ?? undefined);
    return new Response(audio.bytes, { headers: { "Content-Type": audio.contentType, "Content-Length": String(audio.bytes.byteLength), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Speech-Model": audio.model } });
  } catch (error) {
    const safe = error instanceof SpeechError ? error : new SpeechError("SERVER_ERROR", "Question audio is unavailable. You can still read and answer the question.", 500);
    return Response.json({ error: { code: safe.code, message: safe.message } }, { status: safe.status, headers: { "Cache-Control": "no-store" } });
  }
}
