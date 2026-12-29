"use client";

import { LogOut } from "lucide-react";
import { Wordmark } from "@/components/layout/wordmark";
import { Button } from "@/components/ui/button";

export function SessionHeader({ saved, index = 0, count = 1, onExit }: { saved: boolean; index?: number; count?: number; onExit: () => void }) {
  const completed = Math.min(count, index + (saved ? 1 : 0));
  return <header className="border-b bg-card/95">
    <div className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8 lg:px-12">
      <div className="flex items-center gap-6"><Wordmark /><span className="hidden border-l pl-6 text-sm text-muted-foreground sm:block">Practice Viva</span></div>
      <div className="flex items-center gap-3 sm:gap-8">
        <div className="hidden w-32 sm:block">
          <div className="mb-2 flex justify-between text-xs"><span className="text-muted-foreground">Answers saved</span><span className="font-medium">{completed} / {count}</span></div>
          <div role="progressbar" aria-label="Answers saved" aria-valuemin={0} aria-valuemax={count} aria-valuenow={completed} className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${completed / count * 100}%` }} /></div>
        </div>
        <Button variant="ghost" className="h-10 gap-2 text-muted-foreground" onClick={onExit}><LogOut className="size-4" /><span className="hidden sm:inline">Exit session</span></Button>
      </div>
      <div className="flex w-full items-center justify-between border-t pt-3 text-xs text-muted-foreground sm:hidden"><span>Practice viva</span><span>{completed} of {count} answers saved</span></div>
    </div>
  </header>;
}
