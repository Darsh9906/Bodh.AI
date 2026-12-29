"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ChartNoAxesColumn, Check, ChevronDown, FileUp, LoaderCircle, NotebookPen, Sparkles } from "lucide-react";
import { StudyArt } from "./study-art";
import s from "./prepare.module.css";
import { Wordmark } from "@/components/layout/wordmark";
import { studyInputSchema } from "@/lib/study-schema";
import { DocumentUpload } from "@/components/study/document-upload";

const sources = [
  ["upload", FileUp, "Upload file"],
  ["paste", NotebookPen, "Paste notes"],
  ["topic", Sparkles, "Generate with AI"],
] as const;
type Source = typeof sources[number][0];

export function StudyForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [mode, setMode] = useState<Source>("upload");
  const [drafts, setDrafts] = useState({ upload: "", paste: "", topic: "" });
  const notes = drafts[mode];
  const length = notes.trim().length;
  const valid = length >= 300 && length <= 12000;
  const editor = useRef<HTMLTextAreaElement>(null);
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const named = subject.trim().length >= 2 && topic.trim().length >= 2;
  const [processing, setProcessing] = useState(false), [reviewed,setReviewed] = useState(false);
  const referenceRequest = useRef({ body: "", id: "" });
  function updateNotes(value: string) { setDrafts(prev => ({ ...prev, [mode]: value })); setReviewed(false); setError(""); }
  function review(value: string) {
    updateNotes(value);
    requestAnimationFrame(() => {
      editor.current?.focus({ preventScroll: true });
      editor.current?.scrollIntoView({ block: "center" });
    });
  }
  async function reference(form: HTMLFormElement) {
    const values = new FormData(form), body = JSON.stringify({ subject: values.get("subject"), topic: values.get("topic") });
    if (referenceRequest.current.body !== body) referenceRequest.current = { body, id: crypto.randomUUID() };
    setProcessing(true); setError("");
    try { const r = await fetch("/api/study/reference", { method: "POST", headers: { "Content-Type":"application/json", "idempotency-key": referenceRequest.current.id }, body, signal: AbortSignal.timeout(115000) }); const data = await r.json(); if (!r.ok) throw new Error(data.error?.message || "Reference generation failed."); review(data.notes); }
    catch(e) { setError(e instanceof Error ? e.message : "Reference generation failed."); } finally { setProcessing(false); }
  }
  const request = useRef<AbortController | null>(null);
  const previous = useRef({ body: "", id: "" });
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (request.current || processing || !ready) return;
    const form = new FormData(event.currentTarget);
    const parsed = studyInputSchema.safeParse({ subject: form.get("subject"), topic: form.get("topic"), notes: notesWithSource, difficulty: form.get("difficulty"), language: form.get("language"), count: Number(form.get("count")) });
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
  const prefix = mode === "topic" && !notes.startsWith("[AI-generated reference material") ? "[AI-generated reference material — reviewed]\n" : "";
  const notesWithSource = prefix + notes.trim();
  const limit = 12000 - prefix.length;
  const ready = named && valid && length <= limit && reviewed;
  const hint = !named ? "Enter a subject and topic of at least two characters each."
    : length < 300 ? "Add at least 300 characters of study material."
    : length > limit ? "Shorten your material before continuing."
    : !reviewed ? "Review your notes and tick the box to continue." : "";
  return <main className={s.page}>
    <StudyArt />
    <header className={s.header}>
      <Link href="/" aria-label="Bodh-AI home"><Wordmark /></Link>
      <Link href="/analytics"><ChartNoAxesColumn size={17} /> My progress</Link>
    </header>
    <div className={s.wrap}>
      <div className={s.title}>
        <h1>Prepare your viva<span>.</span></h1>
        <p>Bring your study material and choose how you want to practise.</p>
      </div>
      <form onSubmit={submit} className={s.form}>
        <fieldset disabled={busy}>
          <legend className="sr-only">Viva preparation</legend>
          <div className={s.pair}>
            <label>Subject<input name="subject" placeholder="e.g. Biology" value={subject} onChange={e => { setSubject(e.target.value); setReviewed(false); }} readOnly={processing} required minLength={2} maxLength={100} /></label>
            <label>Topic<input name="topic" placeholder="e.g. Photosynthesis" value={topic} onChange={e => { setTopic(e.target.value); setReviewed(false); }} readOnly={processing} required minLength={2} maxLength={100} /></label>
          </div>
          <h2>Study material</h2>
          <div className={s.sources} role="group" aria-label="Material source">
            {sources.map(([id, Icon, label]) => <button type="button" key={id} disabled={processing} aria-pressed={mode === id}
              onClick={() => { if (id !== mode) { setMode(id); setReviewed(false); setError(""); } }}>
              <Icon size={17} />{label}
            </button>)}
          </div>
          <div hidden={mode !== "upload"}>
            <DocumentUpload onNotes={review} onBusy={setProcessing} onRemove={() => updateNotes("")} hasNotes={!!drafts.upload} />
          </div>
          {mode === "topic" && <div className={s.generate}>
            <p>Use Sarvam AI credits to draft notes from your subject and topic. Check the facts before using them in your viva.</p>
            <button type="button" className={s.secondary} disabled={processing || !named} onClick={e => void reference(e.currentTarget.form!)}>
              {processing ? <LoaderCircle className={s.spin} /> : <Sparkles />} {processing ? "Creating notes…" : "Create reference material"}
            </button>
            {error && !notes && <p role="alert">{error}</p>}
          </div>}
          <div hidden={mode !== "paste" && !notes} className={s.review}>
            <label htmlFor="study-notes">{mode === "paste" ? "Your notes" : "Review and edit notes"}</label>
            <textarea ref={editor} id="study-notes" value={notes} onChange={e => updateNotes(e.target.value)}
              readOnly={processing} minLength={300} maxLength={12000} required={mode === "paste" || !!notes}
              aria-describedby="note-count" placeholder="Paste your notes here. Include key ideas, examples and how they connect." />
            <div id="note-count" className={s.counter}>
              <span>{length < 300 ? (300 - length) + " more characters needed" : length > limit ? "Remove " + (length - limit) + " characters" : "Length looks good"}</span>
              <span>{length.toLocaleString("en-US")} / {limit.toLocaleString("en-US")}</span>
            </div>
            <label className={s.check}><input type="checkbox" checked={reviewed} disabled={processing || !valid || length > limit} onChange={e => setReviewed(e.target.checked)} />
              {mode === "upload" ? "I checked the extracted text for errors, missing pages and source labels." : "I’ve reviewed these notes and checked them for accuracy."}
            </label>
          </div>
          <div className={s.settings}>
            <h2>Viva settings</h2>
            <div className={s.options}>
              <label>Difficulty<select name="difficulty" defaultValue="Intermediate">{["Beginner", "Intermediate", "Advanced"].map(x => <option key={x}>{x}</option>)}</select></label>
              <label>Viva language<select name="language"><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="gu-IN">Gujarati</option><option value="bn-IN">Bengali</option><option value="ta-IN">Tamil</option></select></label>
              <div><span>Questions</span><div className={s.count}>{[3,5,10].map(n => <label key={n}><input type="radio" name="count" value={n} defaultChecked={n === 3} aria-label={n + " questions"} />{n}</label>)}</div></div>
            </div>
          </div>
          <details><summary>Privacy and usage limits <ChevronDown size={16} /></summary>
            <p>Files and notes go to Sarvam AI. Avoid sensitive information. Sessions expire after 24 hours. Audio isn’t saved. Generation uses credits and is limited to six requests per hour. Ten questions need more material and may take two minutes.</p>
          </details>
          <button className={s.submit} type="submit" disabled={busy || processing || !ready} aria-describedby="next-step">
            {busy ? <><LoaderCircle className={s.spin} /> Generating your viva…</> : <>Confirm notes and generate viva {ready ? <Check /> : <ArrowRight />}</>}
          </button>
          <p id="next-step" className={s.hint} role="status">{busy ? "Checking each question against your notes…" : hint || "Your notes will be sent to Sarvam AI. Generation uses credits."}</p>
        </fieldset>
        {busy && <button className={s.secondary} type="button" onClick={() => request.current?.abort()}>Cancel waiting</button>}
        {error && (mode !== "topic" || notes) && <p role="alert">{error}</p>}
      </form>
      <footer><Link href="/viva/session">Try a quick demo</Link><Link href="/viva/study">Resume viva</Link><Link href="/">Home</Link></footer>
    </div>
  </main>;
}
