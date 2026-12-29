"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AUDIO_MIME_TYPES, MAX_RECORDING_SECONDS } from "@/lib/constants";
import { audioFileError, durationSchema, normalizeAudioFile } from "@/lib/validation";
import type { AudioGate } from "@/lib/question-speech";
import type { AudioRecording, RecorderStatus, VivaError } from "@/types/viva";

export function useAudioRecorder(gate?: AudioGate) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [recording, setRecording] = useState<AudioRecording | null>(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<VivaError | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [validating, setValidating] = useState(false);
  const generation = useRef(0);
  const busy = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const audioUrl = useRef<string | null>(null);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAt = useRef(0);
  const stoppedAt = useRef(0);

  const releaseMicrophone = useCallback(() => {
    if (interval.current) clearInterval(interval.current);
    if (timeout.current) clearTimeout(timeout.current);
    interval.current = null;
    timeout.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    gate?.release("microphone");
    const audioContext = context.current;
    context.current = null;
    if (audioContext && audioContext.state !== "closed") void audioContext.close().catch(() => {});
  }, [gate]);

  const dispose = useCallback(() => {
    generation.current += 1;
    busy.current = false;
    if (recorder.current) {
      recorder.current.ondataavailable = null;
      recorder.current.onstop = null;
      recorder.current.onerror = null;
      if (recorder.current.state !== "inactive") recorder.current.stop();
      recorder.current = null;
    }
    releaseMicrophone();
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
  }, [releaseMicrophone]);

  const reset = useCallback(() => {
    dispose();
    setRecording(null); setDuration(0); setError(null);
    setAnalyser(null); setStatus("idle"); setValidating(false);
  }, [dispose]);

  const stop = useCallback(() => {
    if (!recorder.current || recorder.current.state !== "recording") return;
    stoppedAt.current = performance.now();
    setStatus("stopping");
    recorder.current.stop();
    releaseMicrophone();
    setAnalyser(null);
  }, [releaseMicrophone]);

  useEffect(() => {
    // Stop on backgrounding to avoid browser timer throttling extending a clip.
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { document.removeEventListener("visibilitychange", onVisibility); dispose(); };
  }, [dispose, stop]);

  const start = useCallback(async () => {
    if (busy.current) return;
    reset();
    if (gate && !gate.acquire("microphone")) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined" || typeof AudioContext === "undefined") {
      gate?.release("microphone");
      setError({ code: "UNSUPPORTED_BROWSER", message: "Microphone recording needs a supported browser on HTTPS or localhost. You can upload an audio file instead." });
      setStatus("error"); return;
    }
    busy.current = true;
    const id = generation.current;
    setStatus("requesting");
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
      if (id !== generation.current) { microphone.getTracks().forEach(track => track.stop()); return; }
      stream.current = microphone;
      const audioContext = new AudioContext();
      context.current = audioContext;
      await audioContext.resume();
      if (id !== generation.current) return;
      const meter = audioContext.createAnalyser();
      meter.fftSize = 256;
      meter.smoothingTimeConstant = 0.7;
      audioContext.createMediaStreamSource(microphone).connect(meter);
      setAnalyser(meter);
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
      const mediaRecorder = new MediaRecorder(microphone, mime ? { mimeType: mime } : undefined);
      recorder.current = mediaRecorder;
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      mediaRecorder.onerror = () => {
        if (id !== generation.current) return;
        reset();
        setError({ code: "RECORDING_ERROR", message: "The microphone stopped unexpectedly. Check your input device and try again, or upload audio." });
        setStatus("error");
      };
      mediaRecorder.onstop = () => {
        if (id !== generation.current) return;
        releaseMicrophone(); setAnalyser(null); busy.current = false;
        const elapsed = ((stoppedAt.current || performance.now()) - startedAt.current) / 1000;
        const type = mediaRecorder.mimeType || chunks[0]?.type || "audio/webm";
        const extension = AUDIO_MIME_TYPES[type.split(";")[0]] ?? "webm";
        const file = new File(chunks, `answer.${extension}`, { type });
        const invalid = audioFileError(file);
        if (invalid || !durationSchema.safeParse(elapsed).success) {
          setError({ code: "INVALID_AUDIO", message: invalid ?? "The recording was too short or exceeded 25 seconds. Please record again." });
          setStatus("error"); return;
        }
        const url = URL.createObjectURL(file);
        audioUrl.current = url;
        setRecording({ file, url, duration: elapsed }); setDuration(elapsed); setStatus("ready");
      };
      stoppedAt.current = 0;
      startedAt.current = performance.now();
      mediaRecorder.start(250);
      setStatus("recording");
      interval.current = setInterval(() => setDuration(Math.min(MAX_RECORDING_SECONDS, (performance.now() - startedAt.current) / 1000)), 100);
      timeout.current = setTimeout(stop, MAX_RECORDING_SECONDS * 1000);
    } catch (cause) {
      if (id !== generation.current) return;
      releaseMicrophone(); setAnalyser(null); busy.current = false;
      const name = cause instanceof Error ? cause.name : "";
      const denied = ["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(name);
      setError({ code: denied ? "PERMISSION_DENIED" : "MICROPHONE_UNAVAILABLE", message: denied
        ? "Microphone access was denied. Allow the microphone in your browser's site settings and try again, or upload an audio file."
        : "Your microphone is unavailable. Connect a microphone, close other apps using it, and try again. You can also upload audio." });
      setStatus("error");
    }
  }, [releaseMicrophone, reset, stop, gate]);

  const upload = useCallback(async (input: File) => {
    if (busy.current) return;
    reset();
    const id = generation.current;
    const file = normalizeAudioFile(input);
    const invalid = audioFileError(file);
    if (invalid) { setError({ code: "INVALID_AUDIO", message: invalid }); setStatus("error"); return; }
    busy.current = true; setValidating(true);
    try {
      if (typeof AudioContext === "undefined") throw new Error("unsupported");
      const decoder = new AudioContext();
      context.current = decoder;
      const decoded = await decoder.decodeAudioData(await file.arrayBuffer());
      if (id !== generation.current) return;
      if (!durationSchema.safeParse(decoded.duration).success) throw new Error("duration");
      const url = URL.createObjectURL(file);
      audioUrl.current = url;
      setRecording({ file, url, duration: decoded.duration }); setDuration(decoded.duration); setStatus("ready");
    } catch (cause) {
      if (id !== generation.current) return;
      setError({ code: "INVALID_AUDIO", message: cause instanceof Error && cause.message === "duration"
        ? "Choose an audio clip of 25 seconds or less. Trim longer recordings before uploading."
        : "This browser could not read the audio. Try a WAV or MP3 file with a duration of 25 seconds or less." });
      setStatus("error");
    } finally {
      if (id === generation.current) { releaseMicrophone(); busy.current = false; setValidating(false); }
    }
  }, [releaseMicrophone, reset]);

  return { status, recording, duration, error, analyser, validating, start, stop, reset, upload };
}
