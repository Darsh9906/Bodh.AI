import "server-only";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename, readdir, unlink, stat } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import type { StudyInput } from "@/lib/study-schema";
import type { VivaQuestion } from "@/types/viva";
import type { AnswerEvaluation } from "@/types/viva";
import type { RubricCriterion } from "@/lib/evaluation-rubric";

export interface StoredQuestion extends VivaQuestion {
  baseQuestionId?: string;
  canonicalQuestion: string; referenceExplanation: string;
  sources: { blockId: string; excerpt: string }[];
  sourceReferences?: string[];
  rubric: RubricCriterion[]; rubricVersion: "generated-v1";
}
export interface StudySession {
  id: string; expiresAt: number; language: StudyInput["language"]; questions: StoredQuestion[];
  assessments?: Record<string, { transcriptHash: string; evaluation: AnswerEvaluation }>;
  followUps?: Record<string, string>;
  lessons?: Record<string, { simple: string; example: string; hint: string; sourceQuote: string; translations?: Partial<Record<"hi-IN" | "gu-IN" | "bn-IN" | "ta-IN", string>> }>;
}
const directory = process.env.BODH_SESSION_DIR || path.join(tmpdir(), "bodh-ai-sessions");
const tokenPattern = /^[a-f0-9]{64}$/;
function filename(token: string) {
  if (!tokenPattern.test(token)) throw new Error("Invalid session access token.");
  return path.join(directory, createHash("sha256").update(token).digest("hex") + ".json");
}
export async function createStudySession(language: StudyInput["language"], questions: StoredQuestion[]) {
  const token = randomBytes(32).toString("hex");
  const session: StudySession = { id: randomUUID(), expiresAt: Date.now() + 24 * 3600_000, language, questions };
  await mkdir(directory, { recursive: true, mode: 0o700 });
  // Remove expired files opportunistically; no document or audio files live here.
  const files = (await readdir(/* turbopackIgnore: true */ directory)).filter(name => /^[a-f0-9]{64}\.json$/.test(name));
  if (files.length > 1000) throw new Error("Session storage is full. Ask the app owner to clear expired sessions.");
  await Promise.all(files.map(async name => {
    const file = path.join(directory, name);
    try { if ((await stat(file)).mtimeMs < Date.now() - 24 * 3600_000) await unlink(file); } catch { /* Another worker may have removed it. */ }
  }));
  const target = filename(token), temporary = target + ".tmp";
  await writeFile(temporary, JSON.stringify(session), { mode: 0o600, flag: "wx" });
  await rename(temporary, target);
  return { token, session };
}
export async function readStudySession(token: string): Promise<StudySession> {
  try {
    const raw = await readFile(filename(token), "utf8");
    if (raw.length > 250_000) throw new Error("size");
    const session = JSON.parse(raw) as StudySession;
    if (session.expiresAt <= Date.now()) throw new Error("expired");
    return session;
  } catch { throw new Error("This session is unavailable or expired. Return to Study to generate a new viva."); }
}
export async function resolveStudyQuestion(id: string, token: string) {
  const session = await readStudySession(token);
  const question = session.questions.find(q => q.id === id);
  if (!question) throw new Error("This question does not belong to this session.");
  return { question, language: session.language };
}
const locks = new Map<string, Promise<void>>();
export async function updateStudySession<T>(token: string, change: (session: StudySession) => Promise<T> | T): Promise<T> {
  const target = filename(token);
  const preceding = locks.get(target) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  locks.set(target, current);
  await preceding;
  try {
    const session = await readStudySession(token);
    const result = await change(session);
    const temporary = `${target}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(session), { mode: 0o600, flag: "wx" });
    await rename(temporary, target);
    return result;
  } finally { release(); if (locks.get(target) === current) locks.delete(target); }
}
export function publicSession(session: StudySession) {
  return { id: session.id, expiresAt: session.expiresAt, language: session.language,
    questions: session.questions.map(({ id, subject, topic, difficulty, prompt, source, sourceReferences, baseQuestionId }) => ({ id, subject, topic, difficulty, prompt, source, sourceReferences, baseQuestionId })) };
}
