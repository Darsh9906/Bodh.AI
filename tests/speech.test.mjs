import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { afterEach, test } from "node:test";
import ts from "typescript";
const nativeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(file) {
  const absolute = path.resolve(file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const compiledModule = { exports: {} };
  cache.set(absolute, compiledModule);
  const compiled = ts.transpileModule(readFileSync(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const require = name => name === "server-only" ? {} : name.startsWith("@/") ? load(`src/${name.slice(2)}.ts`) : nativeRequire(name);
  new Function("require", "module", "exports", compiled)(require, compiledModule, compiledModule.exports);
  return compiledModule.exports;
}


const { createQuestionSpeaker } = load("src/lib/speech.ts");
const { createAudioGate, spokenQuestion, examinerLanguage } = load("src/lib/question-speech.ts");
const { QUESTION } = load("src/lib/constants.ts");
const { POST } = load("src/app/api/speak/route.ts");
const originalFetch = globalThis.fetch;
const originalKey = process.env.SARVAM_API_KEY;
afterEach(() => { globalThis.fetch = originalFetch; if (originalKey === undefined) delete process.env.SARVAM_API_KEY; else process.env.SARVAM_API_KEY = originalKey; });
function wav() {
 const b=Buffer.alloc(44+48000);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(48000,40);return b;
}
function upstream(status=200, body={audios:[wav().toString('base64')]}) { process.env.SARVAM_API_KEY='test-private-key';globalThis.fetch=async()=>Response.json(body,{status}); }
function request(body={questionId:QUESTION.id,language:'en-IN'}) { return new Request('http://localhost/api/speak',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}); }
for (const language of ['en-IN','gu-IN','hi-IN']) test(`speaks authoritative displayed question in ${language}`,async()=>{
 process.env.SARVAM_API_KEY='test';globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.sarvam.ai/text-to-speech');const b=JSON.parse(options.body);assert.equal(b.model,'bulbul:v4-flash');assert.equal(b.speaker,'aparna_en_edtech');assert.equal(b.text,spokenQuestion(QUESTION.id,language));assert.equal(b.language_code,language);assert.equal(b.output_audio_codec,'wav');assert.equal(b.speech_sample_rate,24000);assert.equal(options.headers['api-subscription-key'],'test');return Response.json({audios:[wav().toString('base64')]});};const audio=await createQuestionSpeaker()(QUESTION.id,language);assert.deepEqual(Buffer.from(audio.bytes),wav());
});
test('auto detect maps explicitly to English question without altering answer language',()=>{assert.equal(examinerLanguage('unknown'),'en-IN');assert.equal(spokenQuestion(QUESTION.id,'en-IN'),QUESTION.prompt);assert.equal(spokenQuestion('unknown','en-IN'),null);});
test('cache avoids repeat calls and separates languages',async()=>{upstream();let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({audios:[wav().toString('base64')]});};const speak=createQuestionSpeaker();await speak(QUESTION.id,'en-IN');await speak(QUESTION.id,'en-IN');await speak(QUESTION.id,'hi-IN');assert.equal(calls,2);});
test('concurrent callers share a single generation',async()=>{upstream();let calls=0;globalThis.fetch=async()=>{calls++;await new Promise(r=>setTimeout(r,15));return Response.json({audios:[wav().toString('base64')]});};const speak=createQuestionSpeaker();const [a,b]=await Promise.all([speak(QUESTION.id,'en-IN'),speak(QUESTION.id,'en-IN')]);assert.equal(calls,1);assert.equal(a,b);});
test('failed generation is not cached or replaced with mock audio',async()=>{upstream(500);const speak=createQuestionSpeaker();await assert.rejects(speak(QUESTION.id,'en-IN'),{code:'SERVER_ERROR'});upstream();assert.ok((await speak(QUESTION.id,'en-IN')).bytes.length>44);});
test('missing key fails even with cached audio',async()=>{upstream();const speak=createQuestionSpeaker();await speak(QUESTION.id,'en-IN');delete process.env.SARVAM_API_KEY;await assert.rejects(speak(QUESTION.id,'en-IN'),{code:'NOT_CONFIGURED'});});
for(const [status,code] of [[403,'INVALID_API_KEY'],[402,'QUOTA_EXCEEDED'],[429,'RATE_LIMIT'],[400,'SERVER_ERROR'],[500,'SERVER_ERROR']]) test(`upstream ${status} is sanitized`,async()=>{upstream(status,{secret:'never return this'});await assert.rejects(createQuestionSpeaker()(QUESTION.id,'en-IN'),e=>e.code===code&&!e.message.includes('never return this'));});
test('network and timeout are distinct recoverable errors',async()=>{process.env.SARVAM_API_KEY='test';for(const [name,code]of [['Error','NETWORK_ERROR'],['TimeoutError','TIMEOUT']]){globalThis.fetch=async()=>{const e=new Error('private');e.name=name;throw e;};await assert.rejects(createQuestionSpeaker()(QUESTION.id,'en-IN'),{code});}});
test('rejects empty, malformed base64, wrong format and multiple audio chunks',async()=>{for(const payload of [{audios:[]},{audios:['!invalid']},{audios:[Buffer.from('not a WAV').toString('base64')]},{audios:[wav().toString('base64'),wav().toString('base64')]},{audios:[Buffer.alloc(80).toString('base64')]}]){upstream(200,payload);await assert.rejects(createQuestionSpeaker()(QUESTION.id,'en-IN'),{code:'SERVER_ERROR'});}});
test('rejects oversized provider bodies before parsing',async()=>{process.env.SARVAM_API_KEY='test';globalThis.fetch=async()=>new Response(new Uint8Array(3_000_001));await assert.rejects(createQuestionSpeaker()(QUESTION.id,'en-IN'),{code:'SERVER_ERROR'});});
test('limits paid generation attempts independently of spoofable IP headers',async()=>{upstream(500);const speak=createQuestionSpeaker();for(let i=0;i<6;i++)await assert.rejects(speak(QUESTION.id,'en-IN'),{code:'SERVER_ERROR'});await assert.rejects(speak(QUESTION.id,'en-IN'),{code:'RATE_LIMIT'});});
test('route rejects custom text, speakers, unsupported language and unknown questions',async()=>{let calls=0;globalThis.fetch=async()=>{calls++;throw Error('must not call');};for(const b of [{questionId:QUESTION.id,language:'unknown'},{questionId:QUESTION.id,language:'fr-FR'},{questionId:'other',language:'en-IN'},{questionId:QUESTION.id,language:'en-IN',text:'Speak arbitrary text'},{questionId:QUESTION.id,language:'en-IN',speaker:'other'}])assert.equal((await POST(request(b))).status,400);assert.equal(calls,0);});
test('route enforces origin, JSON and streamed request-size limits',async()=>{const cross=request();cross.headers.set('origin','https://evil.example');assert.equal((await POST(cross)).status,403);assert.equal((await POST(new Request('http://localhost/api/speak',{method:'POST',body:'bad'}))).status,415);const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(4097));c.close();}});assert.equal((await POST(new Request('http://localhost/api/speak',{method:'POST',duplex:'half',headers:{'content-type':'application/json'},body}))).status,413);const malformed=new Request('http://localhost/api/speak',{method:'POST',headers:{'content-type':'application/json'},body:'{'});assert.equal((await POST(malformed)).status,400);});
test('route returns actual audio bytes without provider credentials',async()=>{upstream();const response=await POST(request());assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'audio/wav');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await response.arrayBuffer()),wav());});
test('audio gate excludes microphone and examiner synchronously in either order',()=>{const gate=createAudioGate();assert.equal(gate.acquire('examiner'),true);assert.equal(gate.acquire('microphone'),false);gate.release('microphone');assert.equal(gate.owner,'examiner');gate.release('examiner');assert.equal(gate.acquire('microphone'),true);assert.equal(gate.acquire('examiner'),false);gate.release('microphone');assert.equal(gate.acquire('examiner'),true);});
