import type { Classification, ConceptEvaluation, Confidence } from "@/types/viva";
export const MULTIPLIERS: Readonly<Record<Classification, number>> = Object.freeze({ correct: 1, mostly_correct: 0.75, partial: 0.5, minimal: 0.25, missing: 0, incorrect: 0 });
export function scoreConcepts(concepts: ConceptEvaluation[], rubric: readonly { conceptId: string; name: string; maximumMarks: number }[]) {
  if (!rubric.length || new Set(rubric.map(r => r.conceptId)).size !== rubric.length || concepts.length !== rubric.length || new Set(concepts.map(c => c.conceptId)).size !== rubric.length) throw new Error("Invalid criteria");
  const scored = rubric.map(r => {
    const c = concepts.find(c => c.conceptId === r.conceptId);
    if (!c || !Object.hasOwn(MULTIPLIERS, c.classification) || !Number.isFinite(r.maximumMarks) || r.maximumMarks <= 0) throw new Error("Invalid criterion");
    return { ...c, name: r.name, maximumMarks: r.maximumMarks, earnedMarks: r.maximumMarks * MULTIPLIERS[c.classification], isMisconception: c.classification === "incorrect" || c.misconception !== null };
  });
  const total = rubric.reduce((sum, r) => sum + r.maximumMarks, 0);
  return { concepts: scored, score: Math.min(100, Math.max(0, scored.reduce((sum, c) => sum + c.earnedMarks, 0) / total * 100)) };
}
export function confidenceAnalysis(confidence: Confidence, score: number) {
  const selectedConfidence = { "very-confident": 90, "somewhat-confident": 65, unsure: 35, "dont-know": 10 }[confidence];
  const confidenceGap = selectedConfidence - score;
  return { selectedConfidence, confidenceGap, label: confidenceGap > 25 ? "Potential overconfidence" : confidenceGap < -25 ? "Potential underconfidence" : "Broadly aligned",
    message: confidenceGap > 25 ? "Use the concept gaps to check your explanation before your next attempt." : confidenceGap < -25 ? "You demonstrated more than you expected. Build on these strengths." : "Your confidence broadly matches the understanding demonstrated here." };
}
export const improvement = (previous: number, current: number) => current - previous;
export const performanceLabel = (score: number) => score >= 85 ? "Excellent" : score >= 70 ? "Strong" : score >= 50 ? "Developing" : "Needs revision";
