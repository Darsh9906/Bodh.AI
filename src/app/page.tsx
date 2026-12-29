import Link from "next/link";
import { ArrowRight, BookOpen, Mic, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/layout/wordmark";

export default function Home() {
  return <div className="flex min-h-svh flex-col">
    <header className="border-b bg-white"><div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 sm:px-12"><Wordmark /><span className="text-xs text-muted-foreground">A Bodh-AI learning experience</span></div></header>
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-16">
      <span className="mb-5 text-xs font-semibold uppercase tracking-[0.15em] text-primary">Your practice space</span>
      <h1 className="text-3xl font-semibold leading-tight tracking-[-1px] sm:text-4xl">Don&apos;t just study.<br />Prove you understood.</h1>
      <p className="mt-5 text-base leading-7 text-muted-foreground">A little less memorising. A little more explaining.<br className="hidden sm:block" /> Put your understanding into your own words.</p>
      <Link href="/study" className="mt-7 rounded-xl bg-primary px-5 py-4 text-center text-sm font-medium text-white">Create a viva from your study notes</Link>
      <Link href="/analytics" className="mt-3 rounded-xl border bg-white px-5 py-3 text-center text-sm font-medium text-primary">View learning analytics</Link>
      <section className="panel mt-9 p-6 sm:p-7" aria-label="Available practice session">
        <div className="mb-5 flex items-center gap-2 text-xs font-medium text-muted-foreground"><BookOpen className="size-4 text-primary" />Artificial Neural Networks</div>
        <h2 className="text-xl font-semibold tracking-tight">Backpropagation</h2>
        <p className="mt-2 text-sm text-muted-foreground">Intermediate · 1 question · Up to 25 seconds to answer</p>
        <div className="my-6 flex items-start gap-2.5 text-sm leading-6 text-muted-foreground"><Mic className="mt-1 size-4 shrink-0" /><p>Speak in English, Hindi, Gujarati, or a mix. Review your transcript and save it on this device.</p></div>
        <Link href="/viva/session" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-primary">Enter viva room<ArrowRight className="size-4" /></Link>
      </section>
      <p className="mt-5 flex items-start gap-2 px-1 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />Audio is processed through Sarvam AI when you transcribe. Bodh-AI does not permanently store your audio.</p>
    </main>
    <footer className="px-6 pb-7 text-center text-xs text-muted-foreground">Bodh-AI · Learn a new skill, one explanation at a time.</footer>
  </div>;
}
