import "server-only";
import { resolveStudyQuestion } from "@/lib/study-store";
import { z } from "zod";
import { inspectAudio } from "@/lib/audio-validation";
import { QUESTION_SPEECH_VERSION, spokenQuestion, type SpeechLanguage } from "@/lib/question-speech";
import type { ErrorCode } from "@/types/viva";

export const SPEECH_MODEL = "bulbul:v4-flash";
// A documented education persona. Sarvam allows every supported language with it.
export const SPEECH_SPEAKER = "aparna_en_edtech";
export class SpeechError extends Error {
  constructor(public code: ErrorCode, message: string, public status: number) { super(message); }
}
export interface QuestionAudio { bytes: Uint8Array<ArrayBuffer>; contentType: "audio/wav"; model: string; speaker: string }
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const responseSchema = z.object({ audios: z.array(z.string().min(1).max(2_800_000)).length(1) });

// Public fixed questions only. Cache never contains student audio or transcripts.
export function createQuestionSpeaker() {
  const cache = new Map<string, { expires: number; audio: QuestionAudio }>();
  const inFlight = new Map<string, Promise<QuestionAudio>>();
  let windowStart = 0;
  let requests = 0;
  return async function speak(questionId: string, language: SpeechLanguage, token?: string): Promise<QuestionAudio> {
    let text = spokenQuestion(questionId, language);
    if (!text && token) {
      try {
        const resolved = await resolveStudyQuestion(questionId, token);
        if (resolved.language !== language) throw new Error("language");
        text = resolved.question.prompt;
      } catch { throw new SpeechError("INVALID_REQUEST", "Session unavailable or language does not match the generated question.", 403); }
    }
    if (!text) throw new SpeechError("INVALID_REQUEST", "This question or language is not supported for playback.", 400);
    const key = process.env.SARVAM_API_KEY?.trim();
    if (!key) throw new SpeechError("NOT_CONFIGURED", "Question voice is not configured. Ask the app owner to check the server's Sarvam key.", 503);
    const settings = { text, language_code: language, model: SPEECH_MODEL, speaker: SPEECH_SPEAKER, pace: 0.95, temperature: 0.3, speech_sample_rate: 24000, output_audio_codec: "wav", enable_preprocessing: false };
    const cacheKey = JSON.stringify([QUESTION_SPEECH_VERSION, settings]);
    const now = Date.now();
    for (const [id, entry] of cache) if (entry.expires <= now) cache.delete(id);
    const cached = cache.get(cacheKey);
    if (cached) return cached.audio;
    const pending = inFlight.get(cacheKey);
    if (pending) return pending;
    if (now - windowStart >= 60_000) { windowStart = now; requests = 0; }
    if (requests >= 6 || inFlight.size >= 3) throw new SpeechError("RATE_LIMIT", "Question voice is busy. Wait a minute and try again.", 429);
    requests++;
    const task = (async (): Promise<QuestionAudio> => {
      try {
        const response = await fetch("https://api.sarvam.ai/text-to-speech", {
          method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "api-subscription-key": key },
          body: JSON.stringify(settings), signal: AbortSignal.timeout(35_000),
        });
        if (!response.ok) {
          await response.body?.cancel();
          if ([401, 403].includes(response.status)) throw new SpeechError("INVALID_API_KEY", "Sarvam could not authenticate question voice. Ask the app owner to check the key or model access.", 502);
          if (response.status === 402) throw new SpeechError("QUOTA_EXCEEDED", "The Sarvam account needs credits for question voice. You can still read and answer the question.", 503);
          if (response.status === 429) throw new SpeechError("RATE_LIMIT", "Sarvam's voice limit was reached. Wait a moment, then retry.", 429);
          throw new SpeechError("SERVER_ERROR", "Sarvam could not generate question audio. Read the question or try again shortly.", 502);
        }
        if (!response.body) throw new SpeechError("SERVER_ERROR", "Sarvam returned no question audio. Please retry.", 502);
        const reader = response.body.getReader();
        const parts: Uint8Array<ArrayBuffer>[] = [];
        let size = 0;
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 3_000_000) { await reader.cancel(); throw new SpeechError("SERVER_ERROR", "Question audio exceeded the supported size.", 502); }
            parts.push(new Uint8Array(value));
          }
        } finally { reader.releaseLock(); }
        let encoded: string;
        try { encoded = responseSchema.parse(JSON.parse(await new Blob(parts).text())).audios[0]; }
        catch { throw new SpeechError("SERVER_ERROR", "Sarvam returned unreadable question audio. Please retry.", 502); }
        if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) throw new SpeechError("SERVER_ERROR", "Sarvam returned invalid question audio. Please retry.", 502);
        const buffer = Buffer.from(encoded, "base64");
        if (buffer.length <= 44 || buffer.length > MAX_AUDIO_BYTES || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") throw new SpeechError("SERVER_ERROR", "Sarvam returned an unsupported audio format. Please retry.", 502);
        const audio: QuestionAudio = { bytes: new Uint8Array(buffer), contentType: "audio/wav", model: SPEECH_MODEL, speaker: SPEECH_SPEAKER };
        const inspection = await inspectAudio(new File([audio.bytes], "question.wav", { type: "audio/wav" }));
        if (!inspection.valid || inspection.duration === null || inspection.duration <= 0 || inspection.duration > 35) throw new SpeechError("SERVER_ERROR", "Sarvam returned an invalid question audio clip. Please retry.", 502);
        if (cache.size >= 12) cache.delete(cache.keys().next().value!);
        cache.set(cacheKey, { expires: Date.now() + 6 * 60 * 60 * 1000, audio });
        return audio;
      } catch (error) {
        if (error instanceof SpeechError) throw error;
        if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)) throw new SpeechError("TIMEOUT", "Generating question audio timed out. Please retry.", 504);
        throw new SpeechError("NETWORK_ERROR", "The server could not reach Sarvam for question voice. Please retry.", 502);
      }
    })();
    inFlight.set(cacheKey, task);
    try { return await task; } finally { inFlight.delete(cacheKey); }
  };
}
export const speakQuestion = createQuestionSpeaker();
