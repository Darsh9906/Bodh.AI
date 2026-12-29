"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ANSWER_STORAGE_KEY, QUESTION } from "@/lib/constants";
import { getQuestion } from "@/lib/questions";
import { reviewedAnswerSchema } from "@/lib/validation";
import { answerEvaluationSchema } from "@/lib/evaluation-schema";
import { clearAttempts, persistAttempt, readAttempts, readLegacyDraft } from "@/lib/attempt-storage";
import type { AudioRecording, Confidence, EvaluatedAttempt, EvaluationStatus, LanguageCode, TranscriptionResponse, TranscriptionStatus, VivaError, VivaQuestion } from "@/types/viva";

export interface GeneratedContext { question: VivaQuestion; token: string; language: Exclude<LanguageCode, "unknown"> }
export function useVivaSession(generated?: GeneratedContext) {
  const [question, setQuestion] = useState<VivaQuestion>(generated?.question ?? QUESTION);
  const [assisted, setAssisted] = useState(!!generated?.question.baseQuestionId);
  const [draftSaved, setDraftSaved] = useState(false);
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const [language, setLanguage] = useState<LanguageCode>(generated?.language ?? "unknown");
  const [transcript, setTranscript] = useState("");
  const [originalTranscript, setOriginalTranscript] = useState<string | null>(null);
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [status, setStatus] = useState<TranscriptionStatus>("idle");
  const [error, setError] = useState<VivaError | null>(null);
  const [evaluationStatus, setEvaluationStatus] = useState<EvaluationStatus>("idle");
  const [evaluationError, setEvaluationError] = useState<VivaError | null>(null);
  const [attempt, setAttempt] = useState<EvaluatedAttempt | null>(null);
  const [history, setHistory] = useState<EvaluatedAttempt[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const request = useRef<AbortController | null>(null);
  const evaluationRequest = useRef<AbortController | null>(null);
  const requestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const evaluationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelRequests = useCallback(() => {
    request.current?.abort(); request.current = null;
    evaluationRequest.current?.abort(); evaluationRequest.current = null;
    if (requestTimer.current) clearTimeout(requestTimer.current);
    if (evaluationTimer.current) clearTimeout(evaluationTimer.current);
    requestTimer.current = null; evaluationTimer.current = null;
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const attempts = readAttempts(localStorage);
        setHistory(attempts);
        const last = attempts.filter(a => a.questionId === (generated?.question.id ?? QUESTION.id)).at(-1);
        const draft = generated ? (() => {
          const raw = sessionStorage.getItem(`bodh-ai:draft:${generated.question.id}`);
          if (!raw) return null;
          const parsed = reviewedAnswerSchema.safeParse(JSON.parse(raw));
          return parsed.success && parsed.data.questionId === generated.question.id ? parsed.data : null;
        })() : readLegacyDraft(localStorage);
        if (last && (!draft || last.evaluation.evaluatedAt >= draft.savedAt)) {
          setQuestion(generated?.question ?? getQuestion(last.questionId)!); setAttempt(last);
          setAssisted(last.assisted); setConfidence(last.confidence); setLanguage(last.selectedLanguage);
          setTranscript(last.transcript); setOriginalTranscript(last.originalTranscript);
          setDetectedLanguage(last.detectedLanguage); setDuration(last.durationSeconds);
          setStatus("success"); setEvaluationStatus("success");
        } else {
          if (draft) {
            setConfidence(draft.confidence); setLanguage(draft.selectedLanguage);
            setTranscript(draft.transcript); setDetectedLanguage(draft.detectedLanguage);
            setDuration(draft.durationSeconds); setStatus("success"); setDraftSaved(true);
            // Phase 1 did not retain original provider text; do not invent it.
          }
        }
      } catch {
        setStorageError("Saved data could not be read or browser storage is unavailable. Existing data has not been overwritten. You can still practise and evaluate.");
      }
      setRestored(true);
    });
    return () => { active = false; cancelRequests(); };
  }, [cancelRequests, generated]);

  const transcribe = useCallback(async (recording: AudioRecording) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort("timeout"), 55_000);
    requestTimer.current = timer;
    setStatus("processing"); setError(null);
    try {
      const form = new FormData();
      form.append("file", recording.file); form.append("language", language);
      form.append("duration", String(recording.duration));
      const response = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
      const payload: TranscriptionResponse = await response.json();
      if (request.current !== controller) return;
      if ("error" in payload) { setError(payload.error); setStatus("error"); return; }
      if (!response.ok || !payload.data || typeof payload.data.transcript !== "string") throw new Error("response");
      // Preserve Sarvam output exactly: no trim, normalization, translation or rewriting.
      setTranscript(payload.data.transcript); setOriginalTranscript(payload.data.transcript);
      setDetectedLanguage(payload.data.languageCode); setDuration(recording.duration);
      setAttempt(null); setEvaluationStatus("idle"); setEvaluationError(null); setStatus("success");
    } catch {
      if (request.current !== controller) return;
      setError({ code: controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR", message: controller.signal.aborted
        ? "Transcription timed out. Your recording is still available; please try again."
        : "Could not get a transcription. Check your connection and try again; your recording is still here." });
      setStatus("error");
    } finally {
      clearTimeout(timer);
      if (request.current === controller) { request.current = null; requestTimer.current = null; }
    }
  }, [language]);

  function saveAttempt(value: EvaluatedAttempt) {
    try {
      const attempts = persistAttempt(localStorage, value);
      setHistory(attempts); setStorageError(null);
      // A successfully persisted evaluation supersedes a Phase 1 draft.
      try { if (generated) sessionStorage.removeItem(`bodh-ai:draft:${question.id}`); else localStorage.removeItem(ANSWER_STORAGE_KEY); } catch { /* Evaluation is already safely saved. */ }
    } catch (cause) {
      setStorageError(cause instanceof Error && cause.message.startsWith("This browser already") ? cause.message
        : "Your evaluation succeeded, but this browser could not save it. Allow site storage and use Retry saving. Keep this page open to retain your feedback.");
    }
  }

  async function evaluate() {
    if (evaluationRequest.current || !confidence || !transcript.trim() || status !== "success") return;
    if (attempt?.transcript === transcript && attempt.questionId === question.id) return;
    const controller = new AbortController();
    evaluationRequest.current = controller;
    const timer = setTimeout(() => controller.abort("timeout"), 70_000);
    evaluationTimer.current = timer;
    setEvaluationStatus("processing"); setEvaluationError(null);
    try {
      // Confidence, language labels and original audio are intentionally excluded.
      const response = await fetch("/api/evaluate", { method: "POST", headers: { "Content-Type": "application/json", ...(generated ? { "x-study-token": generated.token } : {}) }, body: JSON.stringify({ questionId: question.id, transcript }), signal: controller.signal });
      const payload = await response.json();
      if (evaluationRequest.current !== controller) return;
      if (payload.error) { setEvaluationError(payload.error); setEvaluationStatus("error"); return; }
      const parsed = answerEvaluationSchema.safeParse(payload.data);
      if (!response.ok || !parsed.success || parsed.data.questionId !== question.id) throw new Error("response");
      const completed: EvaluatedAttempt = { version: 2, subject: question.subject, topic: question.topic, assisted: assisted || !!generated?.question.baseQuestionId, questionId: question.id, originalTranscript, transcript, confidence, selectedLanguage: language, detectedLanguage, durationSeconds: duration, evaluation: parsed.data };
      setAttempt(completed); setEvaluationStatus("success");
      saveAttempt(completed);
    } catch {
      if (evaluationRequest.current !== controller) return;
      setEvaluationError({ code: controller.signal.aborted ? "TIMEOUT" : "EVALUATION_FAILED", message: controller.signal.aborted
        ? "Evaluation timed out. Your transcript is unchanged; please try again."
        : "Evaluation could not be completed. Your transcript is unchanged; check your connection and try again." });
      setEvaluationStatus("error");
    } finally {
      clearTimeout(timer);
      if (evaluationRequest.current === controller) { evaluationRequest.current = null; evaluationTimer.current = null; }
    }
  }

  function changeTranscript(value: string) {
    if (evaluationRequest.current || attempt) return;
    setDraftSaved(false); setTranscript(value); setEvaluationError(null);
    setEvaluationStatus("idle");
  }

  function reset(nextQuestion: VivaQuestion = question) {
    cancelRequests();
    setDraftSaved(false); setAssisted(!!generated?.question.baseQuestionId || history.some(a => a.questionId === nextQuestion.id) || !!attempt);
    setQuestion(nextQuestion); setTranscript(""); setOriginalTranscript(null);
    setDetectedLanguage(null); setAttempt(null); setStatus("idle"); setError(null);
    setEvaluationStatus("idle"); setEvaluationError(null); setDuration(0); setConfidence(null);
    try { if (generated) sessionStorage.removeItem(`bodh-ai:draft:${question.id}`); else localStorage.removeItem(ANSWER_STORAGE_KEY); } catch { /* Storage does not block a new recording. */ }
  }

  function clearHistory() {
    try { clearAttempts(localStorage); setHistory([]); setStorageError(null); }
    catch { setStorageError("Saved attempts could not be cleared. Allow site storage or clear this site's data in browser settings."); }
  }

  function save() {
    if (!confidence || !transcript.trim()) return;
    try {
      (generated ? sessionStorage : localStorage).setItem(generated ? `bodh-ai:draft:${question.id}` : ANSWER_STORAGE_KEY, JSON.stringify({ version: 1, questionId: question.id, question: question.prompt, confidence, selectedLanguage: language, detectedLanguage, transcript, durationSeconds: duration, savedAt: new Date().toISOString() }));
      setDraftSaved(true); setStorageError(null);
    } catch { setStorageError("Your answer could not be saved. Allow browser storage and try again."); }
  }
  const currentAttempt = attempt?.transcript === transcript && attempt.questionId === question.id ? attempt : null;
  const saved = !!currentAttempt && history.some(item => item.evaluation.id === currentAttempt.evaluation.id);
  return { question, assisted, setAssisted, save, draftSaved, confidence, setConfidence, language, setLanguage, transcript, setTranscript: changeTranscript, originalTranscript, detectedLanguage, status, error, evaluationStatus, evaluationError, attempt: currentAttempt, history, storageError, restored, saved, transcribe, evaluate, retrySave: () => { if (currentAttempt) saveAttempt(currentAttempt); }, reset, clearHistory };
}
