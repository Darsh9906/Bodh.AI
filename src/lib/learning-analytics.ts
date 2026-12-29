import { confidenceAnalysis } from "@/lib/scoring";
import type { SessionRecord } from "@/lib/session-history";
import type { EvaluatedAttempt, ScoredConcept } from "@/types/viva";

export type SessionView = { record: SessionRecord; completed: boolean; completedAt: string | null; score: number | null; assessed: number; total: number; attempts: { questionId: string; prompt: string; attempt: EvaluatedAttempt | null; sourceReferences?: string[] }[] };
export type GapView = { questionId: string; topic: string; name: string; conceptId: string; earned: number; maximum: number; percentage: number; assisted: boolean; missingUnderstanding: string | null; sourceReferences?: string[] };
export type Comparison = { previous: EvaluatedAttempt; current: EvaluatedAttempt; difference: number; kind: "independent" | "assisted" };
const round = (value: number) => Number(value.toFixed(1));
const mean = (values: number[]) => values.length ? round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
const byTime = (a: EvaluatedAttempt, b: EvaluatedAttempt) => Date.parse(a.evaluation.evaluatedAt) - Date.parse(b.evaluation.evaluatedAt);
function sameRubric(a: EvaluatedAttempt, b: EvaluatedAttempt) {
  if (a.evaluation.rubricVersion !== b.evaluation.rubricVersion) return false;
  const signature = (concepts: ScoredConcept[]) => concepts.map(c => `${c.conceptId}:${c.name}:${c.maximumMarks}`).sort().join("|");
  return signature(a.evaluation.concepts) === signature(b.evaluation.concepts);
}

export function buildLearningAnalytics(attempts: EvaluatedAttempt[], sessions: SessionRecord[]) {
  const ordered = [...attempts].sort(byTime);
  const questionInfo = new Map(sessions.flatMap(s => s.questions.map(q => [q.id, { ...q, sessionId: s.id }] as const)));
  const latest = new Map<string, EvaluatedAttempt>();
  for (const attempt of ordered) latest.set(attempt.questionId, attempt);
  const latestAttempts = [...latest.values()].sort(byTime);
  const sessionViews: SessionView[] = sessions.map(record => {
    const originals = record.questions.filter(q => !q.baseQuestionId);
    const details = record.questions.map(q => ({ questionId: q.id, prompt: q.prompt, attempt: latest.get(q.id) ?? null, sourceReferences: q.sourceReferences }));
    const originalResults = originals.map(q => latest.get(q.id)).filter((a): a is EvaluatedAttempt => !!a);
    const completed = originals.length > 0 && originalResults.length === originals.length;
    return { record, completed, completedAt: completed ? originalResults.map(a => a.evaluation.evaluatedAt).sort().at(-1)! : null,
      score: completed ? mean(originalResults.map(a => a.evaluation.score)) : null, assessed: originalResults.length, total: originals.length, attempts: details };
  }).sort((a, b) => Date.parse(b.completedAt ?? b.record.createdAt) - Date.parse(a.completedAt ?? a.record.createdAt));
  const gaps: GapView[] = latestAttempts.flatMap(attempt => attempt.evaluation.concepts.filter(c => c.earnedMarks < c.maximumMarks * 0.75).map(c => ({
    questionId: attempt.questionId, topic: attempt.topic, name: c.name, conceptId: c.conceptId, earned: c.earnedMarks, maximum: c.maximumMarks,
    percentage: round(c.earnedMarks / c.maximumMarks * 100), assisted: attempt.assisted, missingUnderstanding: c.missingUnderstanding,
    sourceReferences: questionInfo.get(attempt.questionId)?.sourceReferences,
  }))).sort((a, b) => a.percentage - b.percentage || a.topic.localeCompare(b.topic));
  const topicGroups = new Map<string, EvaluatedAttempt[]>();
  for (const attempt of latestAttempts) { const key = `${attempt.subject}||${attempt.topic}`; topicGroups.set(key, [...(topicGroups.get(key) ?? []), attempt]); }
  const topics = [...topicGroups].map(([key, group]) => ({ subject: key.split("||")[0], topic: key.split("||")[1], score: mean(group.map(a => a.evaluation.score))!, assessments: group.length, independent: group.filter(a => !a.assisted).length, assisted: group.filter(a => a.assisted).length })).sort((a, b) => b.score - a.score);
  const comparisons: Comparison[] = [];
  const seen = new Map<string, EvaluatedAttempt[]>();
  for (const attempt of ordered) {
    const family = questionInfo.get(attempt.questionId)?.baseQuestionId ?? attempt.questionId;
    const prior = seen.get(family) ?? [];
    const comparable = [...prior].reverse().find(previous => sameRubric(previous, attempt));
    if (comparable) comparisons.push({ previous: comparable, current: attempt, difference: round(attempt.evaluation.score - comparable.evaluation.score), kind: !comparable.assisted && !attempt.assisted ? "independent" : "assisted" });
    seen.set(family, [...prior, attempt]);
  }
  const independent = ordered.filter(a => !a.assisted), assisted = ordered.filter(a => a.assisted);
  const recommendations = gaps.slice(0, 3).map(gap => ({ topic: gap.topic, concept: gap.name, message: `Review ${gap.name} in ${gap.topic}, then explain it again in your own words without notes.`, evidence: gap.missingUnderstanding, sourceReferences: gap.sourceReferences }));
  const highConfidenceGaps = ordered.filter(a => confidenceAnalysis(a.confidence, a.evaluation.score).confidenceGap > 25).length;
  return { attempts: ordered, sessionViews, completedSessions: sessionViews.filter(s => s.completed), ungroupedAttempts: ordered.filter(a => !questionInfo.has(a.questionId)),
    averageScore: mean(latestAttempts.map(a => a.evaluation.score)), latestAssessmentCount: latestAttempts.length, independent: { count: independent.length, average: mean(independent.map(a => a.evaluation.score)) }, assisted: { count: assisted.length, average: mean(assisted.map(a => a.evaluation.score)) },
    gaps, topics, strongTopics: topics.filter(t => t.score >= 70), weakTopics: topics.filter(t => t.score < 70), comparisons, recommendations, highConfidenceGaps,
    timeline: ordered.map((attempt, index) => ({ index: index + 1, date: attempt.evaluation.evaluatedAt, score: attempt.evaluation.score, confidence: confidenceAnalysis(attempt.confidence, attempt.evaluation.score).selectedConfidence, assisted: attempt.assisted, topic: attempt.topic })) };
}
