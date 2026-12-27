import "server-only";
import { AUDIO_MIME_TYPES } from "@/lib/constants";
import { transcriptionSchema } from "@/lib/validation";
import type { ErrorCode, LanguageCode, Transcription } from "@/types/viva";

export class TranscriptionError extends Error {
  constructor(public code: ErrorCode, message: string, public status: number) { super(message); }
}

export async function transcribeAudio(file: File, language: LanguageCode, signal?: AbortSignal): Promise<Transcription> {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) throw new TranscriptionError("NOT_CONFIGURED", "Speech transcription is not configured. Ask the app owner to set SARVAM_API_KEY on the server.", 503);

  const form = new FormData();
  // MediaRecorder includes codec parameters (e.g. audio/webm;codecs=opus).
  // Sarvam's MIME allowlist requires the bare container type. Preserve bytes.
  const extension = AUDIO_MIME_TYPES[file.type.split(";")[0].toLowerCase()];
  const mime = ({ webm: "audio/webm", ogg: "audio/ogg", wav: "audio/wav", mp3: "audio/mpeg", m4a: "audio/mp4", flac: "audio/flac" } as Record<string, string>)[extension];
  form.append("file", new Blob([file], { type: mime }), `answer.${extension}`);
  form.append("model", "saaras:v4");
  form.append("language_code", language);
  form.append("mode", language === "en-IN" ? "transcribe" : "codemix");

  try {
    const response = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST", headers: { "api-subscription-key": key }, body: form,
      cache: "no-store",
      signal: AbortSignal.any([AbortSignal.timeout(45_000), ...(signal ? [signal] : [])]),
    });
    // Do not echo upstream errors: their contents are outside our control.
    if ([401, 403].includes(response.status)) throw new TranscriptionError("INVALID_API_KEY", "Sarvam could not authenticate. Ask the app owner to check the server API key.", 502);
    if (response.status === 429) throw new TranscriptionError("RATE_LIMIT", "Sarvam is receiving too many requests. Wait a moment, then try again.", 429);
    if (response.status === 402) throw new TranscriptionError("QUOTA_EXCEEDED", "The Sarvam account has run out of credits. Ask the app owner to check its balance.", 503);
    if ([400, 413, 415, 422].includes(response.status)) throw new TranscriptionError("INVALID_AUDIO", "Sarvam could not process this audio. Try a new recording or a valid audio file of 25 seconds or less.", 422);
    if (!response.ok) throw new TranscriptionError("SERVER_ERROR", "Sarvam is temporarily unavailable. Your recording is still here; try again shortly.", 502);
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new TranscriptionError("SERVER_ERROR", "The transcription service returned an unreadable response. Please try again.", 502); }
    const parsed = transcriptionSchema.safeParse(payload);
    if (!parsed.success) throw new TranscriptionError("SERVER_ERROR", "The transcription service returned an unexpected response. Please try again.", 502);
    if (!parsed.data.transcript.trim()) throw new TranscriptionError("EMPTY_SPEECH", "No speech was detected. Move closer to your microphone and record again.", 422);
    return { transcript: parsed.data.transcript, languageCode: parsed.data.language_code ?? null, requestId: parsed.data.request_id ?? null };
  } catch (error) {
    if (error instanceof TranscriptionError) throw error;
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) {
      throw new TranscriptionError("TIMEOUT", "Transcription took too long or was cancelled. Please try again.", 504);
    }
    throw new TranscriptionError("NETWORK_ERROR", "The server could not reach Sarvam. Check the connection and try again.", 502);
  }
}
