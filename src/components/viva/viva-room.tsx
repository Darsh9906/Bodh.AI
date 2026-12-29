"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { SessionHeader } from "@/components/layout/session-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QuestionCard } from "@/components/viva/question-card";
import { RecorderPanel } from "@/components/viva/recorder-panel";
import { TranscriptPanel } from "@/components/viva/transcript-panel";
import { EvaluationPanel, AttemptHistory } from "@/components/viva/evaluation-panel";
import { SessionSidebar } from "@/components/viva/session-sidebar";
import { QuestionVoiceControls } from "@/components/viva/question-voice-controls";
import { useQuestionVoice } from "@/hooks/useQuestionVoice";
import { createAudioGate, examinerLanguage, spokenQuestion } from "@/lib/question-speech";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import type { GeneratedContext } from "@/hooks/useVivaSession";
import { useVivaSession } from "@/hooks/useVivaSession";
import { AdaptivePanel } from "@/components/study/adaptive-panel";
import type { VivaQuestion } from "@/types/viva";

export function VivaRoom({ generated, index = 0, count = 1, onNext, onFollowUp }: { generated?: GeneratedContext; index?: number; count?: number; onNext?: () => void; onFollowUp?: (question: VivaQuestion) => void }) {
  const router = useRouter();
  const [audioGate] = useState(createAudioGate);
  const recorder = useAudioRecorder(audioGate);
  const session = useVivaSession(generated);
  const voiceLanguage = generated?.language ?? examinerLanguage(session.language);
  const voice = useQuestionVoice(session.question.id, voiceLanguage, audioGate, generated?.token);
  const stopAudio = () => { voice.stop(); document.querySelectorAll("audio").forEach(element => element.pause()); audioGate.release("examiner"); };
  const [dialog, setDialog] = useState<"exit" | "rerecord" | null>(null);
  const recordingBusy = ["recording", "requesting", "stopping"].includes(recorder.status) || recorder.validating;
  const locked = recordingBusy || !!recorder.recording || session.status === "success" || !session.restored;
  const unsaved = !session.saved && !session.draftSaved && (!!recorder.recording || !!session.transcript || recordingBusy);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function confirm() {
    voice.stop();
    if (dialog === "exit") { recorder.reset(); router.push("/"); }
    else { session.reset(); recorder.reset(); }
    setDialog(null);
  }

  return <div className="viva-shell flex min-h-svh flex-col">
    <a href="#viva-main" className="skip-link">Skip to viva</a>
    <SessionHeader saved={session.saved} index={index} count={count} onExit={() => setDialog("exit")} />
    <main id="viva-main" className="mx-auto w-full max-w-[1184px] flex-1 px-5 pb-12 pt-7 sm:px-8 sm:pt-9">
      <div className="mb-6 flex items-center gap-2 text-xs text-muted-foreground"><span>Practice space</span><ChevronRight className="size-3" /><span className="text-foreground">Viva room</span></div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow">Question {index + 1} of {count}</p><h1 className="mt-2 text-[32px] leading-tight sm:text-[42px]">Explain what you understand.</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Take your time. Speak naturally, then review your words.</p></div><span className="rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground">{generated ? "Study viva" : "Quick demo"} · {count} {count === 1 ? "question" : "questions"}</span></div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-6">
          <QuestionCard topic={session.question.topic} index={index} count={count} prompt={spokenQuestion(session.question.id, voiceLanguage) ?? session.question.prompt} voiceControls={<QuestionVoiceControls voice={voice} blocked={recordingBusy || !session.restored} autoLanguage={session.language === "unknown"} />} confidence={session.confidence} onConfidenceChange={session.setConfidence} locked={locked} />
          <RecorderPanel examinationLanguageLocked={!!generated} recorder={{ ...recorder, start: async () => { stopAudio(); await recorder.start(); } }} onAnswerPlayback={stopAudio} language={session.language} onLanguageChange={language => { stopAudio(); session.setLanguage(language); }} hasConfidence={session.confidence !== null} transcriptionStatus={session.status} transcriptionError={session.error} onTranscribe={() => { if (recorder.recording) void session.transcribe(recorder.recording); }} onRerecord={() => setDialog("rerecord")} loading={!session.restored} />
          <TranscriptPanel locked={session.evaluationStatus === "processing" || !!session.attempt} ready={session.status === "success"} transcript={session.transcript} onChange={session.setTranscript} detectedLanguage={session.detectedLanguage} saved={session.saved || session.draftSaved} onSave={session.save} storageError={session.storageError} />
          <div className="results-surface"><EvaluationPanel session={session} onReattempt={() => setDialog("rerecord")} /></div>
          {generated && session.attempt && <AdaptivePanel attempt={session.attempt} token={generated.token} question={session.question} onFollowUp={onFollowUp} gate={audioGate} onBeforeListen={voice.stop} />}
          {onNext && <Button disabled={!session.attempt || !session.saved || recordingBusy || session.evaluationStatus === "processing"} onClick={() => { voice.stop(); recorder.reset(); onNext(); }}>{index + 1 === count ? "Complete session" : "Next question"}</Button>}
          <div className="history-surface"><AttemptHistory attempts={generated ? session.history.filter(a => a.questionId === session.question.id) : session.history} onClear={session.clearHistory} /></div>
        </div>
        <SessionSidebar question={session.question} hasConfidence={session.confidence !== null} hasTranscript={session.status === "success"} saved={session.saved} />
      </div>
      <footer className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t pt-5 text-xs text-muted-foreground"><p>Bodh-AI / Practice understanding, one explanation at a time.</p><p>Your audio is not saved.</p></footer>
    </main>
    <Dialog open={dialog !== null} onOpenChange={open => { if (!open) setDialog(null); }}>
      <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>{dialog === "exit" ? "Leave this practice session?" : "Start a fresh answer?"}</DialogTitle><DialogDescription className="leading-6">{dialog === "exit" ? session.saved ? "Your reviewed answer is saved on this device. The temporary audio will be discarded." : "Your recording and unsaved transcript will be discarded. Stay to review and save your answer first." : "This clears the current recording and draft. Previous evaluation results stay in your attempt history. You can choose your confidence again."}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" className="h-10" onClick={() => setDialog(null)}>{dialog === "exit" ? "Stay in session" : "Keep answer"}</Button><Button className="h-10" onClick={confirm}>{dialog === "exit" ? "Exit session" : "Start fresh"}</Button></DialogFooter></DialogContent>
    </Dialog>
  </div>;
}
