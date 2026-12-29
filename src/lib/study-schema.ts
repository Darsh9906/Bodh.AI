import { z } from "zod";

export const generatedId = /^gen-[0-9a-f-]{36}-[0-9]{1,2}$/;
export const studyInputSchema = z.strictObject({
  subject: z.string().trim().min(2).max(100), topic: z.string().trim().min(2).max(100),
  notes: z.string().trim().min(300).max(12000),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  language: z.enum(["en-IN", "hi-IN", "gu-IN", "bn-IN", "ta-IN"]), count: z.union([z.literal(3), z.literal(5), z.literal(10)]),
});
export type StudyInput = z.infer<typeof studyInputSchema>;
const text = z.string().min(1).max(1500);
export const generatedCriterionSchema = z.strictObject({
  name: z.string().min(1).max(120), expectedUnderstanding: text, referenceExplanation: text,
  maximumMarks: z.number().int().min(1).max(100), commonMisconceptions: z.array(text).min(1).max(3),
});
export const generatedQuestionSchema = z.strictObject({
  prompt: z.string().min(10).max(350), canonicalQuestion: z.string().min(10).max(350),
  referenceExplanation: text,
  sources: z.array(z.strictObject({ blockId: z.string().max(20), excerpt: text })).min(1).max(5),
  criteria: z.array(generatedCriterionSchema).min(2).max(5),
});
export const generationSchema = z.strictObject({
  insufficientMaterial: z.boolean(), message: z.string().max(500),
  questions: z.array(generatedQuestionSchema).max(10),
});
export function sourceBlocks(notes: string) {
  let reference = notes.startsWith("[AI-generated reference material") ? "AI-generated reference material (reviewed)" : "User-provided notes";
  return notes.split(/\n\s*\n/).filter(s => s.trim()).flatMap(s => {
    const marker = s.match(/^\[Source: (.+?) \| Page (\d+)\]/);
    if (marker) reference = `${marker[1]} · Page ${marker[2]} (reviewed notes)`;
    const sourceReference = reference;
    const blocks = []; for (let i = 0; i < s.length; i += 1500) blocks.push({ text: s.slice(i, i + 1500), sourceReference }); return blocks;
  }).map((block, i) => ({ id: `b${i + 1}`, ...block }));
}
export function validateGeneration(value: unknown, input: StudyInput) {
  const result = generationSchema.parse(value);
  if (result.insufficientMaterial) throw new Error("The notes do not support the requested number of distinct questions. Add more material or choose fewer questions.");
  if (result.questions.length !== input.count) throw new Error("Sarvam returned an incomplete question set. No session was created; retry manually.");
  const blocks = sourceBlocks(input.notes);
  const prompts = new Set<string>();
  for (const q of result.questions) {
    const normalized = q.canonicalQuestion.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (prompts.has(normalized)) throw new Error("Duplicate generated questions. Please revise your notes and retry.");
    prompts.add(normalized);
    if (q.criteria.reduce((s, c) => s + c.maximumMarks, 0) !== 100) throw new Error("Generated rubric weights did not total 100. No session was created.");
    if (new Set(q.criteria.map(c => c.name.toLowerCase())).size !== q.criteria.length) throw new Error("Duplicate rubric criteria.");
    if (q.sources.some(s => !s.excerpt.trim() || !blocks.find(b => b.id === s.blockId)?.text.includes(s.excerpt))) throw new Error("Generated source references could not be verified. No session was created.");
  }
  return result.questions;
}
