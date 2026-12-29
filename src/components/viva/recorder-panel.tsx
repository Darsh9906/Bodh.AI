"use client";

import { ArrowRight, Check, Globe2, LoaderCircle, Mic, RotateCcw, Square, Upload } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { AudioWaveform } from "@/components/viva/audio-waveform";
import { ErrorNotice } from "@/components/viva/error-notice";
import { AUDIO_ACCEPT, formatDuration, LANGUAGES } from "@/lib/constants";
import type { useAudioRecorder } from "@/hooks/useAudioRecorder";
import type { LanguageCode, TranscriptionStatus, VivaError } from "@/types/viva";

interface Props {
  examinationLanguageLocked?: boolean;
  onAnswerPlayback?: () => void;
  recorder: ReturnType<typeof useAudioRecorder>;
  language: LanguageCode;
  onLanguageChange: (language: LanguageCode) => void;
  hasConfidence: boolean;
  transcriptionStatus: TranscriptionStatus;
  transcriptionError: VivaError | null;
  onTranscribe: () => void;
  onRerecord: () => void;
  loading: boolean;
}

export function RecorderPanel({ examinationLanguageLocked, onAnswerPlayback, recorder, language, onLanguageChange, hasConfidence, transcriptionStatus, transcriptionError, onTranscribe, onRerecord, loading }: Props) {
  const upload = useRef<HTMLInputElement>(null);
  const processing = transcriptionStatus === "processing";
  const success = transcriptionStatus === "success";
  const recording = recorder.status === "recording";
  const requesting = recorder.status === "requesting";
  const busy = processing || requesting || recorder.status === "stopping" || recorder.validating;
  const inputLocked = busy || recording || success || loading;
  const error = recorder.error ?? transcriptionError;
  const label = processing ? "Transcribing your answer…" : recorder.validating ? "Checking your audio…" : requesting ? "Allow microphone access" : recorder.status === "stopping" ? "Preparing your recording…" : recording ? "Listening to your answer" : success ? "Your answer is transcribed" : recorder.recording ? "Your recording is ready" : "Ready when you are";

  return <section aria-labelledby="answer-heading" className="panel p-6 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h2 id="answer-heading" className="font-semibold">Your answer</h2><p className="mt-1 text-xs text-muted-foreground">Your words. Your language.</p></div>
      <div className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2">
        <Globe2 className="size-4 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="answer-language" className="sr-only">Examination and answer language</label>
        <select id="answer-language" value={language} disabled={inputLocked || examinationLanguageLocked} onChange={event => onLanguageChange(event.target.value as LanguageCode)} className="max-w-36 bg-transparent pr-2 text-sm outline-none disabled:opacity-60">
          {LANGUAGES.filter(option => examinationLanguageLocked || !["bn-IN", "ta-IN"].includes(option.value)).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
    </div>
    <div className={`mt-6 flex flex-col items-center rounded-xl border px-4 py-7 ${recording ? "border-primary/20 bg-primary/[0.025]" : "border-border/70 bg-background/70"}`}>
      {success ? <div className="flex size-16 items-center justify-center rounded-full bg-success/10 text-success"><Check className="size-7" /></div>
        : <button type="button" aria-label={recording ? "Stop recording" : requesting ? "Waiting for microphone permission" : "Start recording"} onClick={recording ? recorder.stop : recorder.start} disabled={(!recording && (busy || !hasConfidence || !!recorder.recording || loading))} className={`flex size-[72px] shrink-0 items-center justify-center rounded-full shadow-sm transition-colors focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45 ${recording ? "bg-destructive text-primary-foreground hover:bg-destructive/90" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}>
          {busy ? <LoaderCircle className="size-7 animate-spin motion-reduce:animate-none" /> : recording ? <Square className="size-6 fill-current" /> : <Mic className="size-7" />}
        </button>}
      <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 text-sm font-medium">{recording && <span className="size-2 rounded-full bg-destructive" />}{label}</p>
      {!success && <p className="mt-1.5 max-w-sm text-center text-xs leading-5 text-muted-foreground">{requesting ? "Choose Allow in your browser's permission prompt." : recording ? "Speak naturally. Tap the square to finish." : recorder.recording ? "Listen back, then send it for transcription." : !hasConfidence ? "Choose your confidence above, then tap the microphone." : "Tap the microphone to start your answer."}</p>}
      {!success && !recorder.recording && <AudioWaveform analyser={recorder.analyser} />}
      {!success && <div className="mt-2 flex items-center gap-2 font-mono text-xs text-muted-foreground" aria-label={`${Math.floor(recorder.duration)} seconds of 25 seconds`}><span className={recording ? "text-primary" : "text-foreground"}>{formatDuration(recorder.duration)}</span><span>/</span><span>0:25</span></div>}
      {requesting && <Button variant="ghost" className="mt-3 h-10" onClick={recorder.reset}>Cancel microphone request</Button>}
      {recorder.recording && <div className="mt-5 w-full max-w-md"><audio onPlay={onAnswerPlayback} key={recorder.recording.url} controls preload="metadata" src={recorder.recording.url} className="h-10 w-full" aria-label="Play your recorded answer" /></div>}
      {success && <p className="mt-2 text-center text-xs leading-5 text-muted-foreground">Review the transcript below before saving your answer.</p>}
      {recorder.recording && !success && <Button className="mt-5 h-11 px-5" disabled={processing} onClick={onTranscribe}>{processing ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : null}{processing ? "Transcribing…" : transcriptionStatus === "error" ? "Retry transcription" : "Transcribe answer"}{!processing && <ArrowRight />}</Button>}
    </div>
    {error && <div className="mt-4"><ErrorNotice message={error.message} /></div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      {recorder.recording || success ? <Button variant="ghost" className="h-10 px-0 text-muted-foreground" disabled={busy} onClick={onRerecord}><RotateCcw />Re-record answer</Button> : <>
        <input ref={upload} id="audio-upload" type="file" accept={AUDIO_ACCEPT} className="sr-only" tabIndex={-1} disabled={inputLocked || !hasConfidence} onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void recorder.upload(file); }} />
        <Button variant="ghost" className="h-10 px-0 text-muted-foreground" disabled={inputLocked || !hasConfidence} onClick={() => upload.current?.click()}><Upload />Upload audio instead</Button>
      </>}
      <span className="text-xs text-muted-foreground">25 seconds max · 10 MB max</span>
    </div>
    <p className="mt-1 text-xs leading-5 text-muted-foreground">{examinationLanguageLocked ? "Answer in the selected examination language or a natural mix." : "English, Hindi, Gujarati — or a natural mix."} WAV, MP3, M4A, WebM, OGG &amp; FLAC supported.</p>
  </section>;
}
