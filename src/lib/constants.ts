import type { Confidence, LanguageCode, VivaQuestion } from "@/types/viva";

export const MAX_RECORDING_SECONDS = 25;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
export const DURATION_TOLERANCE_SECONDS = 0.5;
export const ANSWER_STORAGE_KEY = "bodh-ai:reviewed-answer:v1";
export const ATTEMPTS_STORAGE_KEY = "bodh-ai:attempts:v2";
export const MAX_TRANSCRIPT_LENGTH = 12000;

export const QUESTION: VivaQuestion = {
  id: "ann-backpropagation-01",
  subject: "Artificial Neural Networks",
  topic: "Backpropagation",
  difficulty: "Intermediate",
  prompt: "Explain backpropagation and how it works in a neural network.",
  source: "static",
};

export const CONFIDENCE_OPTIONS: { value: Confidence; label: string }[] = [
  { value: "very-confident", label: "Very confident" },
  { value: "somewhat-confident", label: "Somewhat confident" },
  { value: "unsure", label: "Unsure" },
  { value: "dont-know", label: "Don't know" },
];

export const LANGUAGES: { value: LanguageCode; label: string }[] = [
  { value: "unknown", label: "Auto detect" },
  { value: "en-IN", label: "English" },
  { value: "hi-IN", label: "Hindi" },
  { value: "gu-IN", label: "Gujarati" },
  { value: "bn-IN", label: "Bengali" },
  { value: "ta-IN", label: "Tamil" },
];

export const AUDIO_MIME_TYPES: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "application/ogg": "ogg",
  "audio/wav": "wav", "audio/wave": "wav", "audio/x-wav": "wav",
  "audio/mpeg": "mp3", "audio/mp3": "mp3",
  "audio/mp4": "m4a", "audio/x-m4a": "m4a",
  "audio/flac": "flac", "audio/x-flac": "flac",
};
export const AUDIO_ACCEPT = ".wav,.mp3,.m4a,.mp4,.webm,.ogg,.flac";
export const formatDuration = (seconds: number) => `0:${Math.floor(seconds).toString().padStart(2, "0")}`;
