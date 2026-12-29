// Run after live-speech.mjs, with the application on :3001 and a disposable
// Chrome debugging session on :9222. Uses real cached Sarvam audio, not fixtures.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const tab = await (await fetch("http://127.0.0.1:9222/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
let serial = 0, requests = 0;
const pending = new Map(), exceptions = [], checks = [];
ws.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const item = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) item.reject(new Error(JSON.stringify(message.error)));
    else item.resolve(message.result);
  } else if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.text);
  else if (message.method === "Page.javascriptDialogOpening") void send("Page.handleJavaScriptDialog", { accept: true });
  else if (message.method === "Network.requestWillBeSent" && message.params.request.url.endsWith("/api/speak")) requests++;
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function wait(expression) {
  const end = Date.now() + 120000;
  while (Date.now() < end) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out: ${expression}`);
}

const session = JSON.parse(readFileSync('.verification/study-session.json','utf8'));
const audio = `document.querySelector('audio[aria-label="Examiner question audio"]')`;
const button = label => `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)})`;
const click = label => evaluate(`${button(label)}.click()`);
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Page.navigate',{url:'http://localhost:3001/study'});
  await wait(`!!document.querySelector('#study-notes')`);
  assert.equal(await evaluate(`document.querySelector('textarea').maxLength`),12000);
  checks.push('Study page has notes and bounded configuration controls');
  await evaluate(`localStorage.clear();sessionStorage.clear();sessionStorage.setItem('bodh-ai:study-token',${JSON.stringify(session.token)})`);
  await send('Page.navigate',{url:'http://localhost:3001/viva/study'});
  await wait(`!!document.querySelector('#question-heading')`);
  for(let i=0;i<3;i++) {
    await wait(`document.querySelector('#question-heading')?.textContent===${JSON.stringify(session.data.questions[i].prompt)}`);
    assert.equal(await evaluate(`document.querySelector('#answer-language').disabled`),true);
    await evaluate(`document.querySelector('input[value="very-confident"]').click()`);
    await click('Listen to question'); await wait(`!${audio}.paused`);
    await evaluate(`document.querySelector('button[aria-label="Start recording"]').click()`);
    await wait(`!!document.querySelector('button[aria-label="Stop recording"]')`);
    assert.equal(await evaluate(`${audio}.paused`),true);
    await new Promise(r=>setTimeout(r,9000));
    await evaluate(`document.querySelector('button[aria-label="Stop recording"]').click()`);
    await wait(`!!${button('Transcribe answer')}`); await click('Transcribe answer');
    await wait(`!!${button('Evaluate my answer')} && !${button('Evaluate my answer')}.disabled`);
    await click('Save reviewed answer');
    await send('Page.reload');
    await wait(`!!${button('Evaluate my answer')} && !${button('Evaluate my answer')}.disabled`);
    await click('Evaluate my answer');
    await wait(`!!${button('Reattempt question')}`);
    checks.push(`Question ${i+1}: real browser recording, Saaras transcription, saved draft recovery, generated-rubric evaluation`);
    await click(i===2?'Complete session':'Next question');
  }
  await wait(`document.body.textContent.includes('Viva completed')`);
  assert.ok(await evaluate(`document.body.textContent.includes('Overall average:')`));
  await send('Page.reload'); await wait(`document.body.textContent.includes('Viva completed')`);
  checks.push('Three-question completion, average and reload recovery');
  for(const width of [320,390,768,1440]) {await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true);}
  assert.deepEqual(exceptions,[]); checks.push('Responsive summary and no browser exceptions');
} catch(error) {checks.push('FAILED: '+error.message);process.exitCode=1;}
finally {writeFileSync('reports/phase4a-browser-results.json',JSON.stringify({checkedAt:new Date().toISOString(),checks,exceptions,requests,microphone:'Chrome fake device fed real Bulbul question WAV; not a human student'},null,2));console.log(JSON.stringify({checks,exceptions}));await send('Page.close');ws.close();}
