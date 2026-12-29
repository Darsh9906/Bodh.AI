"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Wordmark } from "@/components/layout/wordmark";
import { studyInputSchema } from "@/lib/study-schema";
import { DocumentUpload } from "@/components/study/document-upload";

export function StudyForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [processing, setProcessing] = useState(false), [mode,setMode] = useState("notes"), [reviewed,setReviewed] = useState(false);
  const referenceRequest = useRef({ body: "", id: "" });
  function updateNotes(value: string) { setNotes(value); setReviewed(false); }
  async function reference(form: HTMLFormElement) {
    const values = new FormData(form), body = JSON.stringify({ subject: values.get("subject"), topic: values.get("topic") });
    if (referenceRequest.current.body !== body) referenceRequest.current = { body, id: crypto.randomUUID() };
    setProcessing(true); setError("");
    try { const r = await fetch("/api/study/reference", { method: "POST", headers: { "Content-Type":"application/json", "idempotency-key": referenceRequest.current.id }, body, signal: AbortSignal.timeout(115000) }); const data = await r.json(); if (!r.ok) throw new Error(data.error?.message || "Reference generation failed."); updateNotes(data.notes); }
    catch(e) { setError(e instanceof Error ? e.message : "Reference generation failed."); } finally { setProcessing(false); }
  }
  const request = useRef<AbortController | null>(null);
  const previous = useRef({ body: "", id: "" });
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (request.current || processing || !reviewed) return;
    const form = new FormData(event.currentTarget);
    const submittedNotes = mode === "topic" && !notes.startsWith("[AI-generated reference material") ? "[AI-generated reference material — reviewed]\n" + notes : notes;
    const parsed = studyInputSchema.safeParse({ subject: form.get("subject"), topic: form.get("topic"), notes: submittedNotes, difficulty: form.get("difficulty"), language: form.get("language"), count: Number(form.get("count")) });
    if (!parsed.success) { setError("Provide subject, topic and 300–12,000 characters of notes."); return; }
    const body = JSON.stringify(parsed.data);
    if (previous.current.body !== body) previous.current = { body, id: crypto.randomUUID() };
    const controller = new AbortController(); request.current = controller;
    const timer = setTimeout(() => controller.abort(), 125_000);
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json", "idempotency-key": previous.current.id }, body, signal: controller.signal });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Generation failed.");
      sessionStorage.setItem("bodh-ai:study-token", payload.token);
      router.push("/viva/study");
    } catch (cause) { setError(controller.signal.aborted ? "Stopped waiting. Generation may still finish on the server. Retry unchanged notes to recover it without another completed generation." : cause instanceof Error ? cause.message : "Generation failed. Your notes remain here."); }
    finally { clearTimeout(timer); request.current = null; setBusy(false); }
  }
  const inputClass = "mt-2 w-full rounded-lg border bg-white p-3 text-sm";
  return <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8"><Wordmark /><h1 className="mt-8 text-3xl font-semibold tracking-tight">Prepare your viva</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Paste notes you want to understand. Bodh-AI creates questions and fixes their marking criteria before you answer.</p>
    <form onSubmit={submit} className="panel mt-6 space-y-5 p-6">
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Subject<input className={inputClass} name="subject" required minLength={2} maxLength={100} /></label><label className="text-sm font-medium">Topic<input className={inputClass} name="topic" required minLength={2} maxLength={100} /></label></div>
        <label className="block text-sm">Material source<select className={inputClass} value={mode} disabled={processing} onChange={e => { setMode(e.target.value); updateNotes(""); }}><option value="notes">My notes / document upload</option><option value="topic">Topic only — AI-generated reference material</option></select></label>
        {mode === "notes" ? <DocumentUpload onNotes={updateNotes} onBusy={setProcessing} /> : <div className="space-y-3 rounded-lg border p-4"><p className="text-sm">Create AI-generated reference material from your subject and topic, then review it before generating questions. This material may contain errors and is not an authoritative source.</p><Button type="button" variant="outline" disabled={processing} onClick={e => void reference(e.currentTarget.form!)}>{processing ? "Generating reference material..." : "Create reference material"}</Button></div>}
        <label className="block text-sm font-medium" htmlFor="study-notes">{mode === "topic" ? "AI-generated reference material — editable" : "Study notes — editable"}</label><Textarea id="study-notes" value={notes} onChange={e => updateNotes(e.target.value)} disabled={processing} minLength={300} maxLength={12000} required className="min-h-64" placeholder="Paste your study notes here. Include enough explanations and relationships for distinct questions." />
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewed} disabled={processing} onChange={e => setReviewed(e.target.checked)} />I reviewed these notes, corrected extraction errors and checked any missing pages. Keep source/page labels with their text.</label>
        <p className="text-xs text-muted-foreground">{notes.length.toLocaleString()} / 12,000 characters · minimum 300. Review and correct your notes before generating.</p>
        <div className="grid gap-4 sm:grid-cols-3"><label className="text-sm">Difficulty<select name="difficulty" className={inputClass} defaultValue="Intermediate">{["Beginner", "Intermediate", "Advanced"].map(x => <option key={x}>{x}</option>)}</select></label><label className="text-sm">Examination language<select name="language" className={inputClass}><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="gu-IN">Gujarati</option><option value="bn-IN">Bengali</option><option value="ta-IN">Tamil</option></select></label><label className="text-sm">Questions<select name="count" className={inputClass}>{[3,5,10].map(n => <option key={n} value={n}>{n}</option>)}</select></label></div>
        <p className="text-xs leading-5 text-muted-foreground">Notes are sent to Sarvam AI for generation. Do not include sensitive information. Sessions expire after 24 hours; audio is never saved. Generation uses credits, with a local limit of six requests per hour. Ten questions require more material and may take up to two minutes.</p>
        <Button type="submit" disabled={processing || !reviewed || notes.length > 12000}>{busy ? "Generating your viva..." : "Confirm notes and generate viva"}</Button>
      </fieldset>
      {busy && <><p role="status" className="text-sm">Creating source-grounded questions and checking rubrics...</p><Button type="button" variant="outline" onClick={() => request.current?.abort()}>Cancel waiting</Button></>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form><div className="mt-6 flex flex-wrap gap-5 text-sm text-primary"><Link href="/viva/session">Backpropagation quick demo</Link><Link href="/viva/study">Resume generated viva on this tab</Link><Link href="/analytics">Learning analytics</Link><Link href="/">Home</Link></div>
  </main>;
}
