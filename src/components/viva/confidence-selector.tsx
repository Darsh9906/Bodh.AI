"use client";

import { CONFIDENCE_OPTIONS } from "@/lib/constants";
import type { Confidence } from "@/types/viva";

export function ConfidenceSelector({ value, onChange, disabled }: { value: Confidence | null; onChange: (value: Confidence) => void; disabled: boolean }) {
  return <fieldset disabled={disabled} className="border-t pt-6">
    <legend className="sr-only">Confidence before answering</legend>
    <p className="text-sm font-medium">Before you answer, how confident do you feel?</p>
    <p id="confidence-hint" className="mt-1 text-xs leading-5 text-muted-foreground">There&apos;s no right choice. Go with your first instinct.</p>
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {CONFIDENCE_OPTIONS.map(option => <label key={option.value} className={`relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 py-2.5 text-center text-xs font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-primary has-focus-visible:ring-offset-2 ${value === option.value ? "border-primary bg-primary/5 text-primary" : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:bg-secondary/60"} ${disabled ? "cursor-default" : ""}`}>
        <input type="radio" name="confidence" value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} aria-describedby="confidence-hint" className="sr-only" />{option.label}
      </label>)}
    </div>
  </fieldset>;
}
