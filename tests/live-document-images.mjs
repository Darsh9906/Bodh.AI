import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
if(!process.argv.includes("--live")) throw Error("Pass --live to process image fixtures using real Sarvam credits.");
const checks=[];
try {
 for(const [extension,type] of [["png","image/png"],["jpg","image/jpeg"]]) {
  const headers={"x-document-token":Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex")};
  const form=new FormData();form.append("file",new Blob([readFileSync(`.verification/scan.${extension}`)],{type}),`scan.${extension}`);form.append("language","en-IN");form.append("content_type","mixed");
  const response=await fetch("http://localhost:3001/api/documents",{method:"POST",headers,body:form});const submitted=await response.json();assert.equal(response.status,202,JSON.stringify(submitted));
  let status;
  for(let n=0;n<50;n++){await new Promise(r=>setTimeout(r,5500));const r=await fetch("http://localhost:3001/api/documents/status",{headers});status=await r.json();assert.equal(r.status,200,JSON.stringify(status));if(["completed","partially_completed","failed","rejected"].includes(status.status))break;}
  assert.equal(status.status,"completed");const r=await fetch("http://localhost:3001/api/documents/results",{headers});const result=await r.json();assert.equal(r.status,200,JSON.stringify(result));assert.match(result.notes,/chlorophyll/i);checks.push({extension,status:status.status,pages:result.pages.length,characters:result.notes.length});
 }
}catch(e){checks.push({failure:e.message});process.exitCode=1;}
finally{writeFileSync("reports/phase4b-live-images.json",JSON.stringify({simulated:false,fixture:"Printed text rasterized locally, not human handwriting",checks},null,2));console.log(checks);}
