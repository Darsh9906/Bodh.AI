import { generatedId } from "@/lib/study-schema";
import { z } from "zod";
import { QUESTION } from "@/lib/constants";
import type { LanguageCode } from "@/types/viva";

export const speechLanguageSchema = z.enum(["en-IN", "gu-IN", "hi-IN", "bn-IN", "ta-IN"]);
export type SpeechLanguage = z.infer<typeof speechLanguageSchema>;
// One authored question, three equivalent renderings; no hints or rubric content.
const prompts: Readonly<Partial<Record<SpeechLanguage, string>>> = Object.freeze({
  "en-IN": QUESTION.prompt,
  "gu-IN": "બેકપ્રોપેગેશન સમજાવો અને તે ન્યુરલ નેટવર્કમાં કેવી રીતે કાર્ય કરે છે તે જણાવો.",
  "hi-IN": "बैकप्रोपेगेशन समझाइए और बताइए कि यह न्यूरल नेटवर्क में कैसे काम करता है।",
});
export const QUESTION_SPEECH_VERSION = "question-voice-v1";
export function examinerLanguage(language: LanguageCode): SpeechLanguage { return language === "unknown" ? "en-IN" : language; }
export function spokenQuestion(questionId: string, language: SpeechLanguage): string | null {
  return questionId === QUESTION.id ? prompts[language] ?? null : null;
}
export const speakRequestSchema = z.strictObject({ questionId: z.union([z.literal(QUESTION.id), z.string().regex(generatedId)]), language: speechLanguageSchema });

// Synchronous ownership prevents races between click handlers before React renders.
export function createAudioGate() {
  let owner: "examiner" | "microphone" | null = null;
  return {
    acquire(next: "examiner" | "microphone") { if (owner && owner !== next) return false; owner = next; return true; },
    release(current: "examiner" | "microphone") { if (owner === current) owner = null; },
    get owner() { return owner; },
  };
}
export type AudioGate = ReturnType<typeof createAudioGate>;
