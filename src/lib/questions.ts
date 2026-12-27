import { QUESTION } from "@/lib/constants";
import type { VivaQuestion } from "@/types/viva";
export function getQuestion(id: string): VivaQuestion | null { return id === QUESTION.id ? QUESTION : null; }
