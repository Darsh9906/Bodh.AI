import { BookOpen, Check, Lightbulb, ShieldCheck } from "lucide-react";
import type { VivaQuestion } from "@/types/viva";

export function SessionSidebar({ question, hasConfidence, hasTranscript, saved }: { question: VivaQuestion; hasConfidence: boolean; hasTranscript: boolean; saved: boolean }) {
  const activeStep = saved ? 3 : hasTranscript ? 2 : hasConfidence ? 1 : 0;
  return <aside className="space-y-5 lg:sticky lg:top-7 lg:self-start" aria-label="Session information">
    <section className="panel p-6">
      <div className="mb-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><BookOpen className="size-4" />This session</div>
      <dl className="space-y-5">
        <div><dt className="text-xs text-muted-foreground">Subject</dt><dd className="mt-1.5 text-sm font-medium leading-6" dir="auto">{question.subject}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Topic</dt><dd className="mt-1.5 text-sm font-medium" dir="auto">{question.topic}</dd></div>
        <div className="flex items-center justify-between gap-2"><dt className="text-xs text-muted-foreground">Difficulty</dt><dd className="text-xs font-medium text-warning">{question.difficulty}</dd></div>
      </dl>
      <div className="my-6 border-t" />
      <p className="mb-5 text-xs font-medium text-muted-foreground">A small step toward understanding</p>
      <ol className="space-y-5">
        {[{ name: "Check in", description: "Reflect on your confidence" }, { name: "Speak it through", description: "Explain in your own words" }, { name: "Review & evaluate", description: "Make sure it sounds like you" }].map((step, i) => <li key={step.name} aria-current={activeStep === i ? "step" : undefined} className="flex items-start gap-3">
          <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ${activeStep > i ? "bg-success/10 text-success" : activeStep === i ? "bg-primary text-primary-foreground" : "border bg-background text-muted-foreground"}`}>{activeStep > i ? <Check className="size-3.5" /> : i + 1}</span>
          <div><p className={`text-sm font-medium ${activeStep === i ? "text-primary" : "text-foreground"}`}>{step.name}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{step.description}</p></div>
        </li>)}
      </ol>
    </section>
    <section className="rounded-xl border border-primary/10 bg-accent p-6">
      <Lightbulb className="mb-3 size-5 text-primary" aria-hidden="true" />
      <h2 className="text-sm font-semibold">Understanding beats memorising.</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">It&apos;s okay to pause, rephrase, or say you&apos;re unsure. Start with what you know.</p>
    </section>
    <div className="flex items-start gap-2.5 px-1 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" /><p>Audio is sent to Sarvam AI when you transcribe. Bodh-AI does not permanently store it. Reviewed text is sent to Sarvam when you evaluate. Answers and results are saved in this browser until you clear them.</p></div>
  </aside>;
}
