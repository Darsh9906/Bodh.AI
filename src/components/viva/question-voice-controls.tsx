"use client";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorNotice } from "@/components/viva/error-notice";
import type { useQuestionVoice } from "@/hooks/useQuestionVoice";

export function QuestionVoiceControls({ voice, blocked, autoLanguage }: { voice: ReturnType<typeof useQuestionVoice>; blocked: boolean; autoLanguage: boolean }) {
  const { cacheKey, listen, status, attachAudio, onEnded, onPlay, onError, pause, stop, error } = voice;
  const [automatic, setAutomatic] = useState(false);
  const previousKey = useRef(cacheKey);
  useEffect(() => {
    const changed = previousKey.current !== cacheKey;
    previousKey.current = cacheKey;
    let active = true;
    if (changed && automatic && !blocked) void Promise.resolve().then(() => { if (active) void listen(); });
    return () => { active = false; };
  }, [cacheKey, automatic, blocked, listen]);
  const loading = status === "loading";
  const playing = status === "playing";
  const paused = status === "paused";
  const replay = status === "ended" || status === "ready";
  return <div className="mb-6 space-y-3" aria-label="AI voice examiner">
    <audio ref={attachAudio} preload="none" onEnded={onEnded} onPlay={onPlay} onError={onError} aria-label="Examiner question audio" />
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" className="h-10" disabled={blocked || loading} onClick={() => playing ? pause() : void listen(paused)}>
        {loading ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : playing ? <Pause /> : paused ? <Play /> : replay ? <RotateCcw /> : <Volume2 />}
        {loading ? "Preparing question audio..." : playing ? "Pause question" : paused ? "Resume question" : replay ? "Replay question" : "Listen to question"}
      </Button>
      {(playing || paused) && <Button variant="ghost" className="h-10" disabled={blocked} onClick={() => void listen()}>Replay question</Button>}
      {loading && <Button variant="ghost" className="h-10" onClick={stop}>Cancel playback</Button>}
    </div>
    <p role="status" className="text-xs leading-5 text-muted-foreground">{blocked ? "Question playback is unavailable while the microphone is active." : playing ? "Examiner speaking. Starting your recording will stop playback." : paused ? "Question paused. Resume or replay when ready." : loading ? "Generating the spoken question with Sarvam Bulbul." : "AI examiner voice by Sarvam Bulbul."}{autoLanguage ? " Auto detect applies to your answer; the question is read in English." : ""}</p>
    <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><input type="checkbox" className="mt-1" disabled={blocked} checked={automatic} onChange={event => { setAutomatic(event.target.checked); if (event.target.checked) void listen(); else stop(); }} />Read now and automatically when I change the question language.</label>
    {error && <ErrorNotice message={error} />}
  </div>;
}
