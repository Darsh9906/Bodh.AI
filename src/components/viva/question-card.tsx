import { MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { QUESTION } from "@/lib/constants";
import { ConfidenceSelector } from "@/components/viva/confidence-selector";
import type { Confidence } from "@/types/viva";

export function QuestionCard({ confidence, onConfidenceChange, locked, prompt = QUESTION.prompt, topic = QUESTION.topic, index = 0, count = 1, voiceControls }: { topic?: string; index?: number; count?: number; prompt?: string; voiceControls?: ReactNode; confidence: Confidence | null; onConfidenceChange: (value: Confidence) => void; locked: boolean }) {
  return <section aria-labelledby="question-heading" className="panel overflow-hidden">
    <div className="flex items-center justify-between border-b px-6 py-4 sm:px-7">
      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><MessageCircle className="size-4 text-primary" />The question</span>
      <span className="text-xs text-muted-foreground">Question <span className="font-semibold text-foreground">{index + 1}</span> of {count}</span>
    </div>
    <div className="px-6 pb-6 pt-7 sm:px-7">
      <span className="rounded-md bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">{topic}</span>
      <h2 id="question-heading" className="mb-4 mt-4 max-w-xl text-[23px] font-medium leading-[1.45] tracking-[-0.6px] sm:text-[26px]">{prompt}</h2>
      <p className="mb-7 text-sm leading-6 text-muted-foreground">Take a moment to think. Explain it as if you were teaching a friend.</p>
      {voiceControls}
      <ConfidenceSelector value={confidence} onChange={onConfidenceChange} disabled={locked} />
    </div>
  </section>;
}
