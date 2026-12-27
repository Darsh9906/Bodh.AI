"use client";

import { CheckCheck, FileText, Save } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorNotice } from "@/components/viva/error-notice";
import { LANGUAGES, MAX_TRANSCRIPT_LENGTH } from "@/lib/constants";

interface Props { locked?: boolean; ready: boolean; transcript: string; onChange: (value: string) => void; detectedLanguage: string | null; saved: boolean; onSave: () => void; storageError: string | null }

export function TranscriptPanel({ locked, ready, transcript, onChange, detectedLanguage, saved, onSave, storageError }: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (ready) input.current?.focus({ preventScroll: true }); }, [ready]);
  const language = LANGUAGES.find(item => item.value === detectedLanguage)?.label ?? detectedLanguage;
  return <section aria-labelledby="transcript-heading" className="panel p-6 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="transcript-heading" className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-muted-foreground" />Review your transcript</h2>{ready && language && <span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">Detected: {language}</span>}</div>
    {ready ? <>
      <p id="transcript-help" className="mb-4 mt-2 text-sm leading-6 text-muted-foreground">Make it sound like you. Correct any words we didn&apos;t catch.</p>
      <label htmlFor="reviewed-transcript" className="sr-only">Editable answer transcript</label>
      <Textarea disabled={locked} ref={input} id="reviewed-transcript" dir="auto" aria-describedby="transcript-help" value={transcript} onChange={event => onChange(event.target.value)} maxLength={MAX_TRANSCRIPT_LENGTH} className="min-h-40 resize-y p-4 text-sm leading-7" />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span role="status" className={`flex items-center gap-1.5 text-xs ${saved ? "text-success" : "text-muted-foreground"}`}>{saved ? <><CheckCheck className="size-4" />Saved on this device</> : "Only reviewed text is saved on this device."}</span>
        <Button onClick={onSave} disabled={!transcript.trim() || saved} className="h-11 px-4">{saved ? <CheckCheck /> : <Save />}{saved ? "Answer saved" : "Save reviewed answer"}</Button>
      </div>
    </> : <div className="mt-5 rounded-xl border border-dashed px-5 py-7 text-center"><p className="text-sm text-muted-foreground">Your words will appear here.</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Record and transcribe your answer to review it.</p></div>}
    {storageError && <div className="mt-4"><ErrorNotice message={storageError} /></div>}
  </section>;
}
