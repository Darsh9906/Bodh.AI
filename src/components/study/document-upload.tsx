"use client";
import { useEffect, useRef, useState } from "react";
import { CloudUpload, FileText, LoaderCircle, X } from "lucide-react";
import s from "./prepare.module.css";

export function DocumentUpload({ onNotes, onBusy, onRemove, hasNotes }: { onRemove: () => void; hasNotes: boolean; onNotes: (notes: string) => void; onBusy: (busy: boolean) => void }) {
  const [file,setFile] = useState<File | null>(null), [language,setLanguage] = useState("en-IN"), [kind,setKind] = useState("mixed");
  const [busy,setBusy] = useState(false), [message,setMessage] = useState(""), [error,setError] = useState("");
  const token = useRef(""), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [drag, setDrag] = useState(false);
  const [resumable, setResumable] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("bodh-ai:document-token")) {
        const frame = requestAnimationFrame(() => setResumable(true));
        return () => cancelAnimationFrame(frame);
      }
    } catch { /* Storage can be unavailable in private browsing. */ }
  }, []);
  function remove() {
    if (hasNotes && !window.confirm("Remove this document and its edited notes?")) return;
    changed();
    setFile(null);
    onRemove();
  }
  function choose(files: FileList | null) {
    if (!files?.length || busy) return;
    const next = files[0];
    if (files.length !== 1) return setError("Choose one file at a time.");
    if (!/\.(pdf|png|jpe?g)$/i.test(next.name) || !["application/pdf", "image/png", "image/jpeg"].includes(next.type))
      return setError("Choose a PDF, PNG or JPEG file.");
    if (!next.size || next.size > 8 * 1024 * 1024) return setError("Choose a nonempty file up to 8 MiB.");
    if (hasNotes && !window.confirm("Replace the extracted notes with a new document?")) return;
    onRemove();
    changed();
    setFile(next);
  }
  function changed() { token.current = ""; setMessage(""); setError(""); }
  async function run(resume = false) {
    if (controller.current || (!file && !resume)) return;
    const abort = new AbortController(); controller.current = abort; setBusy(true); onBusy(true); setError("");
    const timer = setTimeout(() => abort.abort(),300000);
    try {
      if (resume) {
        token.current = sessionStorage.getItem("bodh-ai:document-token") || "";
        if (!token.current) throw new Error("Choose a file to start a new upload.");
      }
      if (!token.current) token.current = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,"0")).join("");
      sessionStorage.setItem("bodh-ai:document-token",token.current);
      setResumable(true);
      const headers = { "x-document-token": token.current };
      async function call(url: string, init: RequestInit = {}) { const r = await fetch(url,{ ...init, headers, signal: abort.signal }); const data = await r.json(); if (!r.ok) throw new Error(data.error?.message || "Document request failed."); return data; }
      if (!resume) { setMessage("Uploading to Sarvam Document AI?"); const form = new FormData(); form.append("file",file!); form.append("language",language); form.append("content_type",kind); await call("/api/documents",{ method:"POST",body:form }); }
      while (true) {
        setMessage("Processing document. Scans and handwriting may take a few minutes...");
        await new Promise<void>((resolve,reject) => { const stop = () => { clearTimeout(t); reject(new Error("Stopped waiting")); }; const t = setTimeout(() => { abort.signal.removeEventListener("abort",stop); resolve(); },5500); abort.signal.addEventListener("abort",stop,{once:true}); });
        const status = await call("/api/documents/status");
        if (["failed","rejected","cancelled"].includes(status.status)) throw new Error(`Document ${status.status}. Check the file and use Start a new attempt to resubmit; this may use additional credits.`);
        if (["completed","partially_completed"].includes(status.status)) {
          const result = await call("/api/documents/results");
          if (!result.notes.trim()) throw new Error("No readable text was extracted. Try a clearer scan or paste notes.");
          setResumable(false);
          onNotes(result.notes);
          setMessage(`${result.partial ? "Partial extraction: some content is missing. Review every page; upload failed pages separately if needed." : "Extraction complete. Review and correct the notes below."} ${result.tooLong ? "Over 12,000 characters: shorten the notes before generating. Nothing was silently removed." : ""}`);
          break;
        }
      }
    } catch(e) { setMessage(""); setError(abort.signal.aborted ? "Stopped waiting; the job may still run. Resume processing to check it without another upload." : e instanceof Error ? e.message : "Document processing failed."); }
    finally { clearTimeout(timer); controller.current = null; setBusy(false); onBusy(false); }
  }
  return <section className={s.upload} aria-label="Upload study material">
    <fieldset disabled={busy}>
      {!file ? <label className={s.drop} data-drag={drag}
        onDragOver={e => { e.preventDefault(); if (!busy) setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files); }}>
        <input aria-label="Study material file" type="file" accept=".pdf,.png,.jpg,.jpeg"
          onChange={e => { choose(e.target.files); e.target.value = ""; }} />
        <CloudUpload size={32} strokeWidth={1.6} />
        <strong>{drag ? "Drop your file here" : <>Drag a file here or <span>browse files</span></>}</strong>
        <small>PDF, PNG or JPEG · Up to 8 MiB · 10 pages per PDF</small>
      </label> : <>
        <div className={s.file}>
          <FileText size={24} /><div><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024).toLocaleString("en-US")} KiB</small></div>
          <button type="button" aria-label="Remove file" onClick={remove}><X size={19} /></button>
        </div>
        {!hasNotes && <>
        <div className={s.pair}>
          <label>Document language<select value={language} onChange={e => { changed(); setLanguage(e.target.value); }}>
            <option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="gu-IN">Gujarati</option>
          </select></label>
          <label>Text type<select value={kind} onChange={e => { changed(); setKind(e.target.value); }}>
            <option value="mixed">Mixed / scanned</option><option value="printed">Printed</option><option value="handwritten">Handwritten</option>
          </select></label>
        </div>
        <p>Sent to Sarvam AI for extraction. Up to six uploads and 60 pages per hour. Check scanned or handwritten text for errors.</p>
        {!busy && <button type="button" className={s.secondary} onClick={() => void run()}>Extract notes / retry upload</button>}
        {!busy && error && token.current && <button type="button" className={s.link} onClick={changed}>Start a new attempt</button>}
        </>}
      </>}
    </fieldset>
    {resumable && !hasNotes && !busy && (!file || !!token.current) && <button type="button" className={s.link} onClick={() => void run(true)}>Resume processing</button>}
    {message && <p role="status">{busy && <LoaderCircle className={s.spin} />}{message}</p>}
    {busy && <button type="button" className={s.link} onClick={() => controller.current?.abort()}>Stop waiting</button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
