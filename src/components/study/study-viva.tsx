"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { VivaRoom } from "@/components/viva/viva-room";
import { readAttempts } from "@/lib/attempt-storage";
import { recordStudySession } from "@/lib/session-history";
import type { VivaQuestion, EvaluatedAttempt } from "@/types/viva";

interface PublicSession { id: string; expiresAt: number; language: "en-IN" | "hi-IN" | "gu-IN" | "bn-IN" | "ta-IN"; questions: VivaQuestion[] }
export function StudyViva() {
  const [data, setData] = useState<PublicSession | null>(null), [token, setToken] = useState("");
  const [index, setIndex] = useState(0), [error, setError] = useState("");
  const [followUp, setFollowUp] = useState<VivaQuestion | null>(null);
  const [attempts, setAttempts] = useState<EvaluatedAttempt[]>([]);
  useEffect(() => { if (!data) return; let active = true; void Promise.resolve().then(() => { if (!active) return; try { recordStudySession(localStorage, data); } catch { setError("Session details could not be saved for analytics. Allow browser storage to retain session history."); } }); return () => { active = false; }; }, [data]);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const access = sessionStorage.getItem("bodh-ai:study-token");
        if (!access) throw new Error("No generated viva on this tab. Create one from your study notes.");
        const response = await fetch("/api/study", { headers: { "x-study-token": access }, signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error?.message ?? "Session unavailable.");
        const session = payload.data as PublicSession;
        const history = readAttempts(localStorage);
        const originals = session.questions.filter(q => !q.baseQuestionId);
        const saved = Number(sessionStorage.getItem(`bodh-ai:progress:${session.id}`) ?? 0);
        const firstMissing = originals.findIndex(q => !history.some(a => a.questionId === q.id));
        const limit = firstMissing < 0 ? originals.length : firstMissing;
        const restoredIndex = Number.isInteger(saved) && saved >= 0 ? Math.min(saved, limit) : 0;
        setIndex(restoredIndex);
        setFollowUp(session.questions.find(q => q.baseQuestionId === originals[restoredIndex]?.id && !history.some(a => a.questionId === q.id)) ?? null);
        setToken(access); setData(session); setAttempts(history);
      } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not recover session."); }
    })();
    return () => controller.abort();
  }, []);
  const originals = useMemo(() => data?.questions.filter(q => !q.baseQuestionId) ?? [], [data]);
  const generated = useMemo(() => data && index < originals.length ? { question: followUp ?? originals[index], token, language: data.language } : undefined, [data, index, originals, followUp, token]);
  function next() {
    if (!data || !generated) return;
    try {
      const history = readAttempts(localStorage);
      if (!history.some(a => a.questionId === generated.question.id)) throw new Error("Save this assessment before continuing.");
      sessionStorage.setItem(`bodh-ai:progress:${data.id}`, String(index + 1));
      setAttempts(history); setFollowUp(null); setIndex(index + 1);
    } catch { setError("Progress could not be saved. Allow browser storage and retry."); }
  }
  if (!data) return <main className="mx-auto max-w-xl p-8"><div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-semibold">Bodh-AI viva</h1></div><p role={error ? "alert" : "status"} className="my-5">{error || "Restoring your viva..."}</p><Link className="text-primary" href="/study">Return to Study</Link></main>;
  if (!generated) {
    const results = originals.map(q => attempts.filter(a => a.questionId === q.id).at(-1));
    const average = results.reduce((s, a) => s + (a?.evaluation.score ?? 0), 0) / results.length;
    return <main className="mx-auto w-full max-w-3xl p-6 sm:p-10"><div className="flex items-center justify-between gap-3"><h1 className="text-3xl font-semibold">Viva completed</h1></div><p className="my-5 text-muted-foreground">Bodh-AI · {originals.length} questions · {originals[0].subject}</p><section className="panel space-y-5 p-6"><h2 className="text-xl font-semibold">Original assessment average: {average.toFixed(1)} / 100</h2>{originals.map((q, i) => { const follow = data.questions.find(item => item.baseQuestionId === q.id); const reassessment = follow && attempts.find(a => a.questionId === follow.id); const first = results[i]; const comparable = reassessment && first && reassessment.evaluation.concepts.every(c => first.evaluation.concepts.some(old => old.conceptId === c.conceptId && old.maximumMarks === c.maximumMarks)); return <div key={q.id} className="border-t pt-4"><p>{i + 1}. {q.prompt}</p><p className="mt-2 text-sm text-primary">{first?.evaluation.score.toFixed(1)} / 100 · {first?.assisted ? "Assisted" : "Independent"}</p>{comparable && <p className="mt-2 text-sm">Equivalent-criteria reassessment: {reassessment.evaluation.score.toFixed(1)} / 100 ({(reassessment.evaluation.score - first.evaluation.score).toFixed(1)} percentage points). Original: {first.assisted ? "assisted" : "independent"}; follow-up: {reassessment.assisted ? "assisted" : "independent"}.</p>}</div>; })}</section><div className="mt-6 flex gap-5"><Link className="text-primary" href="/study">Prepare another viva</Link><button className="text-primary" onClick={() => { sessionStorage.setItem(`bodh-ai:progress:${data.id}`, "0"); setIndex(0); }}>Review questions and feedback</button></div></main>;
  }
  return <>{error && <p role="alert" className="p-4 text-destructive">{error}</p>}<div className="mx-auto w-full max-w-[1184px] px-5 pt-4 text-sm"><p>Question {index + 1} of {originals.length}{followUp ? " · Concept follow-up" : ""} · Examination language is fixed for this viva.</p><p className="mt-2 text-xs text-muted-foreground">Sources: {generated.question.sourceReferences?.join("; ") || "Reviewed study notes"}</p><progress aria-label="Viva progress" className="mt-2 w-full accent-primary" max={originals.length} value={index} /></div><VivaRoom key={generated.question.id} generated={generated} index={index} count={originals.length} onNext={next} onFollowUp={question => { setFollowUp(question); setData(current => current ? { ...current, questions: [...current.questions.filter(q => q.id !== question.id), question] } : current); }} /></>;
}
