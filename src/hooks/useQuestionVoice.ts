"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { QUESTION_SPEECH_VERSION, type AudioGate, type SpeechLanguage } from "@/lib/question-speech";

type VoiceStatus = "idle" | "loading" | "playing" | "paused" | "ready" | "ended" | "error";
export function useQuestionVoice(questionId: string, language: SpeechLanguage, gate: AudioGate, token?: string) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const attachAudio = useCallback((element: HTMLAudioElement | null) => { audioRef.current = element; }, []);
  const cache = useRef(new Map<string, { url: string; expires: number }>());
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const cacheKey = `${QUESTION_SPEECH_VERSION}:${questionId}:${language}`;

  const cancel = useCallback(() => {
    generation.current++;
    request.current?.abort(); request.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    gate.release("examiner");
  }, [gate]);
  const stop = useCallback(() => { cancel(); setStatus("idle"); setError(null); }, [cancel]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) { setStatus("idle"); setError(null); } });
    return () => { active = false; cancel(); };
  }, [cacheKey, cancel]);
  useEffect(() => {
    const clips = cache.current;
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      cancel();
      for (const clip of clips.values()) URL.revokeObjectURL(clip.url);
      clips.clear();
    };
  }, [cancel, stop]);

  const listen = useCallback(async (resume = false) => {
    if (request.current) return;
    const audio = audioRef.current;
    if (!audio || !gate.acquire("examiner")) {
      setError("Finish or cancel your microphone recording before listening to the question."); return;
    }
    const id = ++generation.current;
    setError(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      let clip = cache.current.get(cacheKey);
      if (clip && clip.expires < Date.now()) { URL.revokeObjectURL(clip.url); cache.current.delete(cacheKey); clip = undefined; }
      if (!clip) {
        setStatus("loading");
        const controller = new AbortController(); request.current = controller;
        timer = setTimeout(() => controller.abort(), 45_000);
        const response = await fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "x-study-token": token } : {}) }, body: JSON.stringify({ questionId, language }), signal: controller.signal });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(typeof payload?.error?.message === "string" ? payload.error.message : "Question audio is unavailable. Please retry.");
        }
        if (response.headers.get("content-type")?.split(";")[0] !== "audio/wav") throw new Error("The server returned an unsupported audio format. Please retry.");
        const blob = await response.blob();
        if (id !== generation.current) return;
        if (!blob.size || blob.size > 2 * 1024 * 1024) throw new Error("Question audio was empty or too large. Please retry.");
        clip = { url: URL.createObjectURL(blob), expires: Date.now() + 6 * 60 * 60 * 1000 };
        if (cache.current.size >= 6) {
          const oldest = cache.current.keys().next().value!;
          URL.revokeObjectURL(cache.current.get(oldest)!.url); cache.current.delete(oldest);
        }
        cache.current.set(cacheKey, clip);
      }
      if (id !== generation.current || gate.owner !== "examiner") return;
      // Avoid mixing the examiner with playback of a previous student recording.
      document.querySelectorAll("audio").forEach(other => { if (other !== audio) other.pause(); });
      if (audio.src !== clip.url) audio.src = clip.url;
      if (!resume) audio.currentTime = 0;
      await audio.play();
      if (id === generation.current) setStatus("playing");
    } catch (cause) {
      if (id !== generation.current) return;
      gate.release("examiner");
      setStatus("error");
      setError(cause instanceof Error && cause.name === "NotAllowedError"
        ? "Your browser blocked playback. Select Listen to question again to allow audio."
        : cause instanceof Error && cause.name === "AbortError" ? "Question audio timed out. Please retry."
        : cause instanceof TypeError ? "Could not load question audio. Check your connection and retry."
        : cause instanceof Error ? cause.message : "Question audio could not be played. Please retry.");
    } finally {
      if (timer) clearTimeout(timer);
      if (id === generation.current) request.current = null;
    }
  }, [cacheKey, questionId, language, gate, token]);
  const pause = () => {
    generation.current++;
    audioRef.current?.pause(); gate.release("examiner"); setStatus("paused");
  };
  const onEnded = () => {
    if (gate.owner !== "examiner") return;
    gate.release("examiner"); setStatus("ended");
  };
  const onPlay = () => { if (gate.owner !== "examiner") audioRef.current?.pause(); };
  const onError = () => {
    // Ignore events queued for a source removed by cancellation or navigation.
    if (!audioRef.current?.getAttribute("src")) return;
    gate.release("examiner"); setStatus("error");
    setError("This browser could not decode question audio. Try replaying or use another browser.");
    const clip = cache.current.get(cacheKey);
    if (clip) { URL.revokeObjectURL(clip.url); cache.current.delete(cacheKey); }
  };
  return { attachAudio, status, error, listen, pause, stop, onEnded, onPlay, onError, cacheKey };
}
