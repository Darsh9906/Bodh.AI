import { MAX_AUDIO_BYTES } from "@/lib/constants";
import { inspectAudio } from "@/lib/audio-validation";
import { audioFileError, durationSchema, transcriptionFieldsSchema } from "@/lib/validation";
import { transcribeAudio, TranscriptionError } from "@/lib/sarvam";
import type { TranscriptionResponse } from "@/types/viva";

export const maxDuration = 60;
const BODY_LIMIT = MAX_AUDIO_BYTES + 64 * 1024;
const json = (body: TranscriptionResponse, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function readForm(request: Request): Promise<FormData> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) throw new TranscriptionError("INVALID_REQUEST", "Send audio as multipart form data.", 415);
  if (Number(request.headers.get("content-length")) > BODY_LIMIT) throw new TranscriptionError("FILE_TOO_LARGE", "Choose an audio file smaller than 10 MB.", 413);
  if (!request.body) throw new TranscriptionError("INVALID_REQUEST", "An audio file is required.", 400);
  // Bound the stream too: Content-Length is optional and cannot be trusted.
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BODY_LIMIT) {
        await reader.cancel();
        throw new TranscriptionError("FILE_TOO_LARGE", "Choose an audio file smaller than 10 MB.", 413);
      }
      chunks.push(new Uint8Array(value));
    }
  } finally { reader.releaseLock(); }
  try {
    return await new Response(new Blob(chunks), { headers: { "Content-Type": type } }).formData();
  } catch { throw new TranscriptionError("INVALID_REQUEST", "The audio upload was incomplete. Please try again.", 400); }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) throw new TranscriptionError("INVALID_REQUEST", "Submit audio from this application.", 403);
    const form = await readForm(request);
    const file = form.get("file");
    const fields = transcriptionFieldsSchema.safeParse({ language: form.get("language"), duration: form.get("duration") });
    if (!(file instanceof File) || !fields.success || ["file", "language", "duration"].some(key => form.getAll(key).length !== 1)) {
      throw new TranscriptionError("INVALID_REQUEST", "Provide one audio file, a supported language, and a duration of 25 seconds or less.", 400);
    }
    const invalid = audioFileError(file);
    if (invalid) throw new TranscriptionError(file.size > MAX_AUDIO_BYTES ? "FILE_TOO_LARGE" : "INVALID_AUDIO", invalid, file.size > MAX_AUDIO_BYTES ? 413 : 422);
    const audio = await inspectAudio(file);
    if (!audio.valid) throw new TranscriptionError("INVALID_AUDIO", "This file does not contain a supported audio recording. Please choose another file.", 422);
    if (audio.duration !== null && !durationSchema.safeParse(audio.duration).success) throw new TranscriptionError("INVALID_AUDIO", "The audio must contain between 0 and 25 seconds of sound.", 422);
    const data = await transcribeAudio(file, fields.data.language, request.signal);
    return json({ data });
  } catch (error) {
    if (error instanceof TranscriptionError) return json({ error: { code: error.code, message: error.message } }, error.status);
    return json({ error: { code: "SERVER_ERROR", message: "The server could not process the upload. Please try again." } }, 500);
  }
}
