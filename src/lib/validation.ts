import { z } from "zod";
import { AUDIO_MIME_TYPES, DURATION_TOLERANCE_SECONDS, MAX_AUDIO_BYTES, MAX_RECORDING_SECONDS, MAX_TRANSCRIPT_LENGTH } from "@/lib/constants";

export const languageSchema = z.enum(["unknown", "en-IN", "hi-IN", "gu-IN", "bn-IN", "ta-IN"]);
export const durationSchema = z.number().finite().positive().max(MAX_RECORDING_SECONDS + DURATION_TOLERANCE_SECONDS);
export const transcriptionFieldsSchema = z.object({
  language: languageSchema,
  duration: z.string().min(1).transform(Number).pipe(durationSchema),
});
export const reviewedAnswerSchema = z.object({
  version: z.literal(1), questionId: z.string(), question: z.string(),
  confidence: z.enum(["very-confident", "somewhat-confident", "unsure", "dont-know"]),
  selectedLanguage: languageSchema, detectedLanguage: z.string().nullable(),
  transcript: z.string().min(1).max(MAX_TRANSCRIPT_LENGTH).refine(text => text.trim().length > 0),
  durationSeconds: durationSchema, savedAt: z.iso.datetime(),
});
export const transcriptionSchema = z.object({
  transcript: z.string().max(MAX_TRANSCRIPT_LENGTH),
  language_code: z.string().nullish(), request_id: z.string().nullish(),
});

export function audioFileError(file: File): string | null {
  if (!file.size) return "This audio file is empty. Record an answer or choose another file.";
  if (file.size > MAX_AUDIO_BYTES) return "Choose an audio file smaller than 10 MB.";
  if (!AUDIO_MIME_TYPES[file.type.split(";")[0].toLowerCase()]) {
    return "Choose a WAV, MP3, M4A, WebM, OGG, or FLAC audio file.";
  }
  return null;
}

// Some operating systems supply no MIME type for audio uploads. Only infer a
// known audio type here; the server independently checks the container bytes.
export function normalizeAudioFile(file: File): File {
  if (file.type && file.type !== "application/octet-stream") return file;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mime = Object.entries(AUDIO_MIME_TYPES).find(([, ext]) => ext === extension)?.[0];
  return new File([file], file.name, { type: extension === "mp4" ? "audio/mp4" : mime ?? file.type });
}
