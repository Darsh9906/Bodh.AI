import { z } from "zod";
import type { VivaQuestion } from "@/types/viva";

export const SESSION_HISTORY_KEY = "bodh-ai:session-history:v1";
const questionSchema = z.strictObject({ id: z.string().min(1).max(100), prompt: z.string().min(1).max(350), baseQuestionId: z.string().max(100).optional(), sourceReferences: z.array(z.string().max(200)).max(5).optional() });
const sessionSchema = z.strictObject({ id: z.uuid(), createdAt: z.iso.datetime(), expiresAt: z.number().positive(), subject: z.string().min(1).max(200), topic: z.string().min(1).max(200), language: z.enum(["en-IN", "hi-IN", "gu-IN", "bn-IN", "ta-IN"]), questions: z.array(questionSchema).min(1).max(20) });
export type SessionRecord = z.infer<typeof sessionSchema>;
const historySchema = z.strictObject({ version: z.literal(1), sessions: z.array(sessionSchema).max(50) });

export function readSessionHistory(storage: Storage): SessionRecord[] {
  const raw = storage.getItem(SESSION_HISTORY_KEY);
  if (!raw) return [];
  if (raw.length > 500_000) throw new Error("Saved session index is too large. Existing data was not changed.");
  return historySchema.parse(JSON.parse(raw)).sessions;
}

export function recordStudySession(storage: Storage, session: { id: string; expiresAt: number; language: SessionRecord["language"]; questions: VivaQuestion[] }): SessionRecord[] {
  const originals = session.questions.filter(q => !q.baseQuestionId);
  if (!originals.length) throw new Error("A study session needs original questions.");
  const record = sessionSchema.parse({ id: session.id, createdAt: new Date(session.expiresAt - 24 * 3600_000).toISOString(), expiresAt: session.expiresAt,
    subject: originals[0].subject, topic: originals[0].topic, language: session.language,
    questions: session.questions.map(({ id, prompt, baseQuestionId, sourceReferences }) => ({ id, prompt, ...(baseQuestionId ? { baseQuestionId } : {}), ...(sourceReferences ? { sourceReferences } : {}) })) });
  const current = readSessionHistory(storage);
  const existing = current.find(item => item.id === record.id);
  if (existing) {
    if (existing.subject !== record.subject || existing.topic !== record.topic || existing.language !== record.language || existing.expiresAt !== record.expiresAt) throw new Error("Saved session details do not match this session.");
    // Follow-ups may be added after the initial session was recorded.
    for (const original of existing.questions.filter(q => !q.baseQuestionId)) if (!record.questions.some(q => q.id === original.id && q.prompt === original.prompt)) throw new Error("Original session questions changed.");
  }
  const updated = [...current.filter(item => item.id !== record.id), record];
  if (updated.length > 50) throw new Error("This browser already has 50 saved sessions. Clear history before saving another.");
  storage.setItem(SESSION_HISTORY_KEY, JSON.stringify({ version: 1, sessions: updated }));
  return updated;
}

export function clearSessionHistory(storage: Storage) { storage.removeItem(SESSION_HISTORY_KEY); }
