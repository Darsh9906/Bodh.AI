import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir, unlink, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";

const directory = process.env.BODH_DOCUMENT_DIR || path.join(tmpdir(), "bodh-ai-documents");
export class DocumentError extends Error { constructor(message: string, public status = 400) { super(message); } }
export const docJson = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "Retry-After": "5" } });
export function documentError(error: unknown) { return docJson({ error: { message: error instanceof DocumentError ? error.message : "Document service unavailable. Retry with the same file and settings to recover the submission." } }, error instanceof DocumentError ? error.status : 502); }
export function checkOrigin(request: Request) {
  if ((request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") throw new DocumentError("Use this application to process documents.", 403);
}
function identity(request: Request) {
  const token = request.headers.get("x-document-token") || "";
  if (!/^[a-f0-9]{64}$/.test(token)) throw new DocumentError("Document access token required.", 403);
  return createHash("sha256").update(token).digest("hex");
}
interface Job { fingerprint: string; filename: string; expires: number; jobId?: string; nextPoll?: number; status?: string; result?: ReturnType<typeof normalizeResults> }
async function save(id: string, job: Job) { await writeFile(path.join(directory, id + ".json"), JSON.stringify(job), { mode: 0o600 }); }
export async function getJob(request: Request) {
  const id = identity(request);
  try { const job: Job = JSON.parse(await readFile(path.join(directory, id + ".json"), "utf8")); if (job.expires < Date.now()) throw Error(); return { id, job }; }
  catch { throw new DocumentError("Document unavailable or expired. Upload again.", 404); }
}
export async function boundedBytes(body: ReadableStream<Uint8Array> | null, limit: number) {
  if (!body) throw new DocumentError("Empty body.");
  const reader = body.getReader(), chunks: Uint8Array<ArrayBuffer>[] = []; let size = 0, expired = false;
  const timer = setTimeout(() => { expired = true; void reader.cancel(); }, 30_000);
  try { while (true) { const { done, value } = await reader.read(); if (expired) throw new DocumentError("Reading document timed out.", 408); if (done) break; size += value.length; if (size > limit) { await reader.cancel(); throw new DocumentError("Document or result exceeds the size limit.", 413); } chunks.push(new Uint8Array(value)); } return new Blob(chunks); }
  finally { clearTimeout(timer); reader.releaseLock(); }
}
export async function provider(endpoint: string, init: RequestInit = {}) {
  const key = process.env.SARVAM_API_KEY?.trim(); if (!key) throw new DocumentError("Sarvam is not configured on the server.", 503);
  const response = await fetch(`https://api.sarvam.ai/doc-ai/v1/job/${endpoint}`, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(45000), headers: { ...init.headers, "api-subscription-key": key } });
  if (!response.ok) { await response.body?.cancel(); throw new DocumentError(response.status === 402 ? "Sarvam credits are insufficient." : response.status === 429 ? "Sarvam is busy. Wait before retrying." : [401,403].includes(response.status) ? "Sarvam denied Document AI access. Check the server account." : `Sarvam Document AI returned HTTP ${response.status}. Retry unchanged settings or check the document.`, response.status === 429 ? 429 : 502); }
  return JSON.parse(await (await boundedBytes(response.body, 2_000_000)).text());
}
export async function validateFile(file: File) {
  if (!file.size || file.size > 8 * 1024 * 1024) throw new DocumentError("Choose a nonempty file up to 8 MiB.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = file.type === "application/pdf" && /\.pdf$/i.test(file.name) && Buffer.from(bytes.subarray(0,5)).toString() === "%PDF-";
  const png = file.type === "image/png" && /\.png$/i.test(file.name) && Buffer.from(bytes.subarray(0,8)).toString("hex") === "89504e470d0a1a0a";
  const jpeg = file.type === "image/jpeg" && /\.jpe?g$/i.test(file.name) && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!pdf && !png && !jpeg) throw new DocumentError("File extension, MIME type and signature must match PDF, PNG or JPEG.");
  if (png) { const header = Buffer.from(bytes); if (header.length < 24 || header.readUInt32BE(16) * header.readUInt32BE(20) > 25_000_000) throw new DocumentError("PNG images must be at most 25 megapixels."); }
  if (pdf) { try { const doc = await PDFDocument.load(bytes); if (doc.getPageCount() < 1 || doc.getPageCount() > 10) throw Error(); } catch { throw new DocumentError("Use an unencrypted, valid PDF with 1–10 pages."); } }
  else { try { const doc = await PDFDocument.create(); const image = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes); if (!image.width || !image.height || image.width * image.height > 25_000_000) throw Error(); } catch { throw new DocumentError("Use a valid PNG or JPEG image up to 25 megapixels."); } }
  return bytes;
}
// Exclusive hourly slots bound paid submissions across workers sharing this directory.
async function reserveBudget() {
  const hour = Math.floor(Date.now() / 3600000);
  for (let n = 0; n < 6; n++) { try { await writeFile(path.join(directory, `budget-${hour}-${n}`), "", { flag: "wx", mode: 0o600 }); return; } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; } }
  throw new DocumentError("Document processing limit reached (six submissions per hour). Try later.", 429);
}
const active = new Set<string>();
export async function submitDocument(request: Request) {
  checkOrigin(request); const id = identity(request);
  if (active.has(id)) throw new DocumentError("Submission in progress. Wait and retry unchanged settings.", 409);
  active.add(id);
  try {
    if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) throw new DocumentError("Multipart upload required.", 415);
    const blob = await boundedBytes(request.body, 8 * 1024 * 1024 + 16384);
    const form = await new Response(blob, { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
    const file = form.get("file"), language = form.get("language"), content = form.get("content_type");
    if (!(file instanceof File) || form.getAll("file").length !== 1 || !["en-IN","hi-IN","gu-IN"].includes(String(language)) || !["printed","handwritten","mixed"].includes(String(content))) throw new DocumentError("Choose one file, its language and text type.");
    const bytes = await validateFile(file);
    const fingerprint = createHash("sha256").update(bytes).update(JSON.stringify([file.name,language,content])).digest("hex");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    for (const name of await readdir(/* turbopackIgnore: true */ directory)) { if (!/^(?:[a-f0-9]{64}\.json|budget-\d+-\d+)$/.test(name)) continue; const target = path.join(directory,name); try { if ((await stat(target)).mtimeMs < Date.now()-86400000) await unlink(target); } catch { /* concurrent cleanup */ } }
    let job: Job;
    try { job = (await getJob(request)).job; } catch (error) { if (!(error instanceof DocumentError) || error.status !== 404) throw error; await reserveBudget(); job = { fingerprint, filename: file.name.replace(/[\x00-\x1f]/g, "").slice(0,120), expires: Date.now()+86400000 }; await save(id,job); }
    if (job.fingerprint !== fingerprint) throw new DocumentError("File or settings changed. Start a new upload.",409);
    if (!job.jobId) {
      const upstream = new FormData(); upstream.append("file",file); upstream.append("language",String(language)); upstream.append("content_type",String(content)); upstream.append("output_format","json");
      const data = await provider("parse", { method: "POST", headers: { "Idempotency-Key": id }, body: upstream });
      if (typeof data.job_id !== "string" || !/^[a-zA-Z0-9_-]{1,150}$/.test(data.job_id)) throw Error("Invalid provider job");
      job.jobId = data.job_id; job.status = "pending"; await save(id,job);
    }
    return { status: job.status, filename: job.filename };
  } finally { active.delete(id); }
}
const terminal = ["completed","partially_completed","failed","rejected","cancelled"];
export async function pollDocument(request: Request, results = false) {
  checkOrigin(request); const { id, job } = await getJob(request);
  if (!job.jobId) throw new DocumentError("Submission uncertain. Retry the same upload to recover it.",409);
  if (results) {
    if (!["completed","partially_completed"].includes(job.status || "")) throw new DocumentError("Results are not available yet.",409);
    if (job.result) return job.result;
    if ((job.nextPoll || 0) > Date.now()) throw new DocumentError("Wait five seconds before retrieving results again.",429);
    job.nextPoll = Date.now()+5000; await save(id,job);
    job.result = normalizeResults(await provider(`${job.jobId}/results`), job.filename); await save(id,job); return job.result;
  }
  if (!terminal.includes(job.status || "")) {
    if ((job.nextPoll || 0) > Date.now()) throw new DocumentError("Wait five seconds before checking again.",429);
    job.nextPoll = Date.now()+5000; await save(id,job);
    const data = await provider(`${job.jobId}/status`);
    if (!["pending","accepted","running",...terminal].includes(data.status)) throw new DocumentError("Unrecognized processing state. Check again later.",502);
    job.status = data.status; if (terminal.includes(data.status)) job.nextPoll = 0; await save(id,job);
  }
  return { status: job.status, filename: job.filename };
}
const resultsSchema = z.object({ status: z.string(), documents: z.array(z.object({ partial: z.boolean().optional(), pages: z.array(z.object({ page_num: z.number().int().min(1).max(10), status: z.string(), blocks: z.array(z.object({ text: z.string().max(100000), reading_order: z.number() })).max(2000) })).max(10) })).max(1) });
export function normalizeResults(value: unknown, filename: string) {
  const data = resultsSchema.parse(value);
  const pages = data.documents.flatMap(d => d.pages).sort((a,b) => a.page_num-b.page_num).map(p => ({ page: p.page_num, status: p.status, text: p.blocks.sort((a,b) => a.reading_order-b.reading_order).map(b => b.text).join("\n\n") }));
  const notes = pages.filter(p => p.text.trim()).map(p => `[Source: ${filename} | Page ${p.page}]\n${p.text}`).join("\n\n");
  return { filename, pages, notes, partial: data.status === "partially_completed" || data.documents.some(d => d.partial) || pages.some(p => !p.text.trim() || ["failed","rejected"].includes(p.status)), tooLong: notes.length > 12000 };
}
