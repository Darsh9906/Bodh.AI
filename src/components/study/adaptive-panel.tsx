"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EvaluatedAttempt, VivaQuestion } from "@/types/viva";
import type { AudioGate } from "@/lib/question-speech";

type RegionalLanguage = "hi-IN" | "gu-IN" | "bn-IN" | "ta-IN";
type Lesson = { simple: string; example: string; hint: string; sourceQuote: string; translations?: Partial<Record<RegionalLanguage, string>> };
export function AdaptivePanel({ attempt, token, question, onFollowUp, gate, onBeforeListen }: { attempt: EvaluatedAttempt; token: string; question: VivaQuestion; onFollowUp?: (question: VivaQuestion) => void; gate: AudioGate; onBeforeListen: () => void }) {
  const [lesson, setLesson] = useState<Lesson | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [language, setLanguage] = useState<"en-IN" | RegionalLanguage>("en-IN");
  const [audioUrl, setAudioUrl] = useState(""); const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { player.current?.pause(); gate.release("examiner"); if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl, gate]);
  async function act(action: "teach" | "translate" | "followup" | "listen", target: "en-IN" | RegionalLanguage = language) {
    if (busy) return;
    if (action === "listen") { onBeforeListen(); if (!gate.acquire("examiner")) { setError("Stop recording before listening to the explanation."); return; } }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/study/adaptive", { method: "POST", headers: { "Content-Type": "application/json", "x-study-token": token }, body: JSON.stringify({ questionId: question.id, action, language: target }) });
      if (action === "listen" && response.ok) {
        const url = URL.createObjectURL(await response.blob());
        setAudioUrl(url); setTimeout(() => { void player.current?.play().catch(() => { gate.release("examiner"); setError("Playback was blocked. Press play on the audio control."); }); }, 0);
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Learning step failed.");
      if (action === "teach") setLesson(data.lesson);
      if (action === "translate") { setLanguage(target); setLesson(current => current ? { ...current, translations: { ...current.translations, [target]: data.translation } } : current); }
      if (action === "followup") onFollowUp?.(data.question);
    } catch (cause) { if (action === "listen") gate.release("examiner"); setError(cause instanceof Error ? cause.message : "Learning step failed."); }
    finally { setBusy(false); }
  }
  const weakest = [...attempt.evaluation.concepts].sort((a, b) => a.earnedMarks / a.maximumMarks - b.earnedMarks / b.maximumMarks)[0];
  const canReassess = !question.baseQuestionId && !!onFollowUp;
  return <section className="panel space-y-4 p-6 sm:p-7" aria-label="Adaptive learning">
    <h2 className="text-lg font-semibold">Assess → identify gap → teach → reassess</h2>
    <p className="text-sm">Focus concept: <strong>{weakest.name}</strong> ({weakest.earnedMarks} / {weakest.maximumMarks}). {weakest.earnedMarks === weakest.maximumMarks && "All criteria were met; you can still practise equivalent wording."}</p>
    <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy} onClick={() => void act("teach")}>{lesson ? "Review Teach Me Mode" : "Teach me"}</Button>{canReassess && <Button disabled={busy} onClick={() => void act("followup")}>Reassess with new wording</Button>}</div>
    {lesson && <div className="space-y-4 rounded-xl border bg-secondary/30 p-4 text-sm leading-6"><p><strong>Simple explanation:</strong> {lesson.simple}</p><p><strong>Real-life example (additional AI-generated context):</strong> {lesson.example}</p><p><strong>Hint:</strong> {lesson.hint}</p><p><strong>Verified source excerpt:</strong> <q>{lesson.sourceQuote}</q></p><p className="text-xs">Source: {question.sourceReferences?.join("; ") || "Reviewed study notes"}</p><div className="flex flex-wrap gap-3">{([ ["hi-IN", "Hindi"], ["gu-IN", "Gujarati"], ["bn-IN", "Bengali"], ["ta-IN", "Tamil"] ] as const).map(([code, label]) => <Button key={code} variant="outline" disabled={busy} onClick={() => void act("translate", code)}>Explain in {label}</Button>)}<Button variant="outline" disabled={busy} onClick={() => void act("listen")}>Listen to explanation</Button></div>{language !== "en-IN" && lesson.translations?.[language] && <p lang={language}><strong>Translation:</strong> {lesson.translations[language]}</p>}{audioUrl && <audio ref={player} controls src={audioUrl} aria-label="Spoken explanation" onPlay={() => { onBeforeListen(); if (!gate.acquire("examiner")) player.current?.pause(); }} onPause={() => gate.release("examiner")} onEnded={() => gate.release("examiner")} />}</div>}
    {question.baseQuestionId && <p className="text-xs text-muted-foreground">This is the final follow-up in this loop. Its rubric is the same as the original, and this assessment is labelled assisted.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
