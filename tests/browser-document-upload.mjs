// Run after live-speech.mjs, with the application on :3001 and a disposable
// Chrome debugging session on :9222. Uses real cached Sarvam audio, not fixtures.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";

const tab = await (await fetch("http://127.0.0.1:9222/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
let serial = 0;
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


const button = label => `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)})`;
const click = label => evaluate(`${button(label)}.click()`);
try {
 await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable');
 await send('Page.navigate',{url:'http://localhost:3001/study'}); await wait(`!!document.querySelector('input[type="file"]')`);
 await new Promise(resolve => setTimeout(resolve,1500));
 await evaluate(`(() => {const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for(const [name,value] of [['subject','Biology'],['topic','Plant transport and photosynthesis']]) {const e=document.querySelector('input[name="'+name+'"]');setter.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));}})()`);
 const {result}=await send('Runtime.evaluate',{expression:`document.querySelector('input[type="file"]')`});
 await send('DOM.setFileInputFiles',{objectId:result.objectId,files:[process.cwd()+'/.verification/document-fixture.pdf']});
 await wait(`!${button('Extract notes / retry upload')}.disabled`);
 await click('Extract notes / retry upload');
 await wait(`document.querySelector('#study-notes').value.includes('Page 5')`);
 checks.push('Browser file upload completed real Sarvam Parse and populated editable notes with page references');
 assert.equal(await evaluate(`${button('Confirm notes and generate viva')}.disabled`),true);
 await evaluate(`document.querySelector('input[type="checkbox"]').click()`);
 assert.equal(await evaluate(`${button('Confirm notes and generate viva')}.disabled`),false);
 checks.push('Review acknowledgement gates generation');
 for(const width of [320,390,768,1440]) {await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true);}
 await click('Confirm notes and generate viva'); await wait(`!!document.querySelector('#question-heading')`);
 assert.ok(await evaluate(`document.body.textContent.includes('Page ')`));
 checks.push('Reviewed document notes generated a real viva and displayed page references');
 assert.deepEqual(exceptions,[]);
} catch(error) {checks.push('FAILED: '+error.message);process.exitCode=1;}
finally {writeFileSync('reports/phase4b-browser-upload.json',JSON.stringify({checkedAt:new Date().toISOString(),checks,exceptions},null,2));console.log(JSON.stringify({checks,exceptions}));await send('Page.close');ws.close();}
