import { ANSWER_STORAGE_KEY, ATTEMPTS_STORAGE_KEY, QUESTION } from "@/lib/constants";
import { attemptHistorySchema, evaluatedAttemptSchema } from "@/lib/evaluation-schema";
import { reviewedAnswerSchema } from "@/lib/validation";
import type { EvaluatedAttempt, ReviewedAnswer } from "@/types/viva";

export function readAttempts(storage: Storage): EvaluatedAttempt[] {
  const raw = storage.getItem(ATTEMPTS_STORAGE_KEY);
  if (!raw) return [];
  if (raw.length > 4_000_000) throw new Error("Saved attempts could not be read. Export or clear this site's storage before saving more.");
  const result = attemptHistorySchema.safeParse(JSON.parse(raw));
  if (!result.success) throw new Error("Saved attempts could not be read. Existing data has not been overwritten.");
  return result.data.attempts;
}

export function persistAttempt(storage: Storage, attempt: EvaluatedAttempt): EvaluatedAttempt[] {
  const validated = evaluatedAttemptSchema.parse(attempt);
  // Read immediately before writing so another tab's completed attempts are retained.
  const history = readAttempts(storage);
  const existing = history.find(item => item.evaluation.id === validated.evaluation.id);
  if (existing) {
    if (JSON.stringify(existing) !== JSON.stringify(validated)) throw new Error("A completed attempt cannot be overwritten.");
    return history;
  }
  const merged = [...history, validated];
  if (merged.length > 50) throw new Error("This browser already has 50 saved attempts. Clear saved attempts to make room. Your new feedback is still available on this page.");
  const serialized = JSON.stringify({ version: 2, attempts: merged });
  if (serialized.length > 4_000_000) throw new Error("Saved attempt history is full. Clear local history before saving more.");
  storage.setItem(ATTEMPTS_STORAGE_KEY, serialized);
  return merged;
}

export function clearAttempts(storage: Storage) { storage.removeItem(ATTEMPTS_STORAGE_KEY); }

export function readLegacyDraft(storage: Storage): ReviewedAnswer | null {
  // Migrate validated Phase 1 drafts by their versioned suffix, without retaining
  // the retired product name in application code. Copy before deleting the old key.
  let key = ANSWER_STORAGE_KEY;
  if (!storage.getItem(key)) {
    for (let i = 0; i < storage.length; i++) {
      const candidate = storage.key(i);
      if (!candidate?.endsWith(":reviewed-answer:v1")) continue;
      try {
        const parsed = reviewedAnswerSchema.safeParse(JSON.parse(storage.getItem(candidate) ?? "null"));
        if (parsed.success && parsed.data.questionId === QUESTION.id) { key = candidate; break; }
      } catch { /* Ignore unrelated or malformed legacy entries; never delete them. */ }
    }
  }
  const raw = storage.getItem(key);
  if (!raw) return null;
  const parsed = reviewedAnswerSchema.safeParse(JSON.parse(raw));
  if (!parsed.success || parsed.data.questionId !== QUESTION.id) return null;
  if (key !== ANSWER_STORAGE_KEY) {
    storage.setItem(ANSWER_STORAGE_KEY, JSON.stringify(parsed.data));
    storage.removeItem(key);
  }
  return parsed.data;
}
