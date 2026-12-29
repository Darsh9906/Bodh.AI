// Explicit opt-in; calls real application routes and Sarvam, never mocks.
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { writeFileSync, mkdirSync } from "node:fs";
import { studySample } from "./study-sample.mjs";
if (!process.argv.includes("--live")) throw Error("Pass --live to use Document AI credits.");
const base = "http://localhost:3001", report = { startedAt: new Date().toISOString(), simulated:false, checks:[] };
mkdirSync(".verification",{recursive:true});
try {
 const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
 for (const paragraph of studySample.notes.split(/\n\s*\n/)) { const page = pdf.addPage(); page.drawText(paragraph,{x:40,y:780,size:12,font,maxWidth:510,lineHeight:18}); }
 const bytes = await pdf.save(); writeFileSync(".verification/document-fixture.pdf",bytes);
 const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex"), headers = {"x-document-token":token};
 const form = new FormData(); form.append("file",new Blob([bytes],{type:"application/pdf"}),"biology-notes.pdf"); form.append("language","en-IN"); form.append("content_type","printed");
 const submitted = await fetch(base+"/api/documents",{method:"POST",headers,body:form}); const submission = await submitted.json();
 report.submission = { status: submitted.status, body: submission }; assert.equal(submitted.status,202,JSON.stringify(submission)); report.checks.push("Real asynchronous Parse submission accepted");
 writeFileSync(".verification/document-access.json",JSON.stringify({token}));
 assert.equal((await fetch(base+"/api/documents/status")).status,403); report.checks.push("Unauthenticated polling denied");
 let status;
 for(let i=0;i<55;i++) { await new Promise(r=>setTimeout(r,5500)); const r = await fetch(base+"/api/documents/status",{headers}); status = await r.json(); assert.equal(r.status,200,JSON.stringify(status)); if (["completed","partially_completed","failed","rejected","cancelled"].includes(status.status)) break; }
 report.terminalStatus = status; assert.ok(["completed","partially_completed"].includes(status.status),JSON.stringify(status));
 const r = await fetch(base+"/api/documents/results",{headers}); const result = await r.json(); assert.equal(r.status,200,JSON.stringify(result)); assert.ok(result.notes.length>=300); assert.ok(result.notes.includes("Page 1"));
 report.pages = result.pages.map(p=>({page:p.page,characters:p.text.length,status:p.status})); report.checks.push("Real page-level extraction retrieved through authenticated results route");
 writeFileSync(".verification/document-notes.json",JSON.stringify({...studySample,notes:result.notes}));
 const session = await fetch(base+"/api/study",{method:"POST",headers:{"Content-Type":"application/json","idempotency-key":crypto.randomUUID()},body:JSON.stringify({...studySample,notes:result.notes})});
 const data = await session.json(); assert.equal(session.status,200,JSON.stringify(data)); writeFileSync(".verification/study-session.json",JSON.stringify(data)); report.checks.push("Real viva generated from extracted notes with frozen rubrics");
 report.sourceReferences = data.data.questions.map(q=>q.sourceReferences);
} catch(e) { report.failure=e.message; process.exitCode=1; }
finally { report.completedAt=new Date().toISOString(); writeFileSync("reports/phase4b-live-document.json",JSON.stringify(report,null,2)); console.log(JSON.stringify(report)); }
