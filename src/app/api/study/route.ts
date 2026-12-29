import { studyInputSchema } from "@/lib/study-schema";
import { generateStudyQuestions } from "@/lib/study-generation";
import { createStudySession, publicSession, readStudySession } from "@/lib/study-store";

export const maxDuration = 130;
let start = 0, requests = 0, active = false;
const completed = new Map<string, { fingerprint: string; token: string; expires: number }>();
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  try { return json({ data: publicSession(await readStudySession(request.headers.get("x-study-token") ?? "")) }); }
  catch { return json({ error: { message: "Session unavailable or expired. Return to Study to create a new viva." } }, 404); }
}
export async function POST(request: Request) {
  let acquired = false;
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") return json({ error: { message: "Use this application to create a viva." } }, 403);
    if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ error: { message: "JSON required." } }, 415);
    const reader = request.body?.getReader(); if (!reader) return json({ error: { message: "Study notes required." } }, 400);
    const chunks: Uint8Array<ArrayBuffer>[] = []; let size = 0, timeout = false;
    const timer = setTimeout(() => { timeout = true; void reader.cancel(); }, 8000);
    try { while (true) { const { value, done } = await reader.read(); if (timeout) throw new Error("Reading notes timed out."); if (done) break; size += value.length; if (size > 64_000) { await reader.cancel(); return json({ error: { message: "Study notes are too large." } }, 413); } chunks.push(new Uint8Array(value)); } }
    finally { clearTimeout(timer); reader.releaseLock(); }
    let body: unknown; try { body = JSON.parse(await new Blob(chunks).text()); } catch { return json({ error: { message: "Invalid JSON." } }, 400); }
    const parsed = studyInputSchema.safeParse(body);
    if (!parsed.success) return json({ error: { message: "Enter subject, topic, 300–12,000 characters of notes, and valid examination settings." } }, 400);
    const id = request.headers.get("idempotency-key") ?? "";
    if (!/^[a-f0-9-]{36}$/.test(id)) return json({ error: { message: "A generation request ID is required." } }, 400);
    const { createHash } = await import("node:crypto");
    const fingerprint = createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
    for (const [key, value] of completed) if (value.expires < Date.now()) completed.delete(key);
    const previous = completed.get(id);
    if (previous) {
      if (previous.fingerprint !== fingerprint) return json({ error: { message: "Use a new request ID after changing the notes." } }, 409);
      return json({ token: previous.token, data: publicSession(await readStudySession(previous.token)) });
    }
    if (Date.now() - start > 3600_000) { start = Date.now(); requests = 0; }
    if (active || requests >= 6) return json({ error: { message: "Generation is busy or the hourly limit is reached. Wait before retrying." } }, 429);
    active = true; acquired = true; requests++;
    const { token, session } = await createStudySession(parsed.data.language, await generateStudyQuestions(parsed.data));
    completed.set(id, { fingerprint, token, expires: session.expiresAt });
    return json({ token, data: publicSession(session) });
  } catch (error) {
    const allowed = /^(Sarvam |The notes |Duplicate |Generated |Generation was |Session storage is )/;
    const message = error instanceof Error && allowed.test(error.message) ? error.message : "Generation failed or timed out. Your notes are unchanged; retry manually.";
    return json({ error: { message: message.slice(0, 250) } }, 502);
  } finally { if (acquired) active = false; }
}
