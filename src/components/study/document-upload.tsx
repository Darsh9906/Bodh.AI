"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function DocumentUpload({ onNotes, onBusy }: { onNotes: (notes: string) => void; onBusy: (busy: boolean) => void }) {
  const [file,setFile] = useState<File | null>(null), [language,setLanguage] = useState("en-IN"), [kind,setKind] = useState("mixed");
  const [busy,setBusy] = useState(false), [message,setMessage] = useState(""), [error,setError] = useState("");
  const token = useRef(""), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function changed() { token.current = ""; setMessage(""); setError(""); }
  async function run(resume = false) {
    if (controller.current || (!file && !resume)) return;
    const abort = new AbortController(); controller.current = abort; setBusy(true); onBusy(true); setError("");
    const timer = setTimeout(() => abort.abort(),300000);
    try {
      if (resume) token.current = sessionStorage.getItem("bodh-ai:document-token") || "";
      if (!token.current) token.current = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,"0")).join("");
      sessionStorage.setItem("bodh-ai:document-token",token.current);
      const headers = { "x-document-token": token.current };
      async function call(url: string, init: RequestInit = {}) { const r = await fetch(url,{ ...init, headers, signal: abort.signal }); const data = await r.json(); if (!r.ok) throw new Error(data.error?.message || "Document request failed."); return data; }
      if (!resume) { setMessage("Uploading securely to Sarvam Document AI..."); const form = new FormData(); form.append("file",file!); form.append("language",language); form.append("content_type",kind); await call("/api/documents",{ method:"POST",body:form }); }
      while (true) {
        setMessage("Processing document. Scans and handwriting may take a few minutes...");
        await new Promise<void>((resolve,reject) => { const stop = () => { clearTimeout(t); reject(new Error("Stopped waiting")); }; const t = setTimeout(() => { abort.signal.removeEventListener("abort",stop); resolve(); },5500); abort.signal.addEventListener("abort",stop,{once:true}); });
        const status = await call("/api/documents/status");
        if (["failed","rejected","cancelled"].includes(status.status)) throw new Error(`Document ${status.status}. Check the file and use Start a new attempt to resubmit; this may use additional credits.`);
        if (["completed","partially_completed"].includes(status.status)) {
          const result = await call("/api/documents/results");
          if (!result.notes.trim()) throw new Error("No readable text was extracted. Try a clearer scan or paste notes.");
          onNotes(result.notes);
          setMessage(`${result.partial ? "Partial extraction: some content is missing. Review every page; upload failed pages separately if needed." : "Extraction complete. Review and correct the notes below."} ${result.tooLong ? "Over 12,000 characters: shorten the notes before generating. Nothing was silently removed." : ""}`);
          break;
        }
      }
    } catch(e) { setError(abort.signal.aborted ? "Stopped waiting; the job may still run. Resume processing to check it without another upload." : e instanceof Error ? e.message : "Document processing failed."); }
    finally { clearTimeout(timer); controller.current = null; setBusy(false); onBusy(false); }
  }
  return <section className="space-y-3 rounded-lg border p-4" aria-label="Upload study material">
    <h2 className="font-medium">Upload study material</h2><p className="text-xs text-muted-foreground">PDF, PNG or JPEG · up to 8 MiB · PDFs up to 10 pages. Printed, scanned and handwritten notes are supported; accuracy varies. Files are sent to Sarvam. Six submissions per hour, up to 60 pages total.</p>
    <fieldset disabled={busy} className="space-y-3"><input aria-label="Study material file" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={e => { changed(); setFile(e.target.files?.[0] || null); }} className="w-full text-sm" />
    <div className="flex flex-wrap gap-3 text-sm"><label>Document language <select value={language} onChange={e => { changed(); setLanguage(e.target.value); }}><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="gu-IN">Gujarati</option></select></label><label>Text type <select value={kind} onChange={e => { changed(); setKind(e.target.value); }}><option value="mixed">Mixed / scanned</option><option value="printed">Printed</option><option value="handwritten">Handwritten</option></select></label></div>
    <div className="flex flex-wrap gap-3"><Button type="button" variant="outline" disabled={!file} onClick={() => void run()}>Extract notes / retry upload</Button><Button type="button" variant="ghost" onClick={() => void run(true)}>Resume processing</Button><Button type="button" variant="ghost" onClick={changed}>Start a new attempt</Button></div></fieldset>
    {busy && <Button type="button" variant="ghost" onClick={() => controller.current?.abort()}>Stop waiting</Button>}
    {message && <p role="status" className="text-sm">{message}</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
