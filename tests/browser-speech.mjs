// Run after live-speech.mjs, with the application on :3001 and a disposable
// Chrome debugging session on :9222. Uses real cached Sarvam audio, not fixtures.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";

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
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out: ${expression}`);
}
const audio = `document.querySelector('audio[aria-label="Examiner question audio"]')`;
const button = label => `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)})`;
const click = label => evaluate(`${button(label)}.click()`);
try {
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Page.navigate", { url: "http://localhost:3001/viva/session" });
  await wait(`!!document.querySelector('#answer-language')`);
  await evaluate("localStorage.clear()"); await send("Page.reload");
  await wait(`${button("Listen to question")} && !${button("Listen to question")}.disabled`);
  assert.equal(requests, 0); checks.push("No automatic generation before interaction");
  await click("Listen to question"); await wait(`!${audio}.paused && ${audio}.currentTime > 0`);
  await click("Pause question"); assert.equal(await evaluate(`${audio}.paused`), true);
  await click("Resume question"); await wait(`!${audio}.paused`);
  await click("Replay question"); await wait(`!${audio}.paused`);
  assert.equal(requests, 1); checks.push("Real WAV decoding, listen, pause, resume and replay; one request");
  await evaluate(`document.querySelector('input[value="very-confident"]').click()`);
  await evaluate(`document.querySelector('button[aria-label="Start recording"]').click()`);
  await wait(`!!document.querySelector('button[aria-label="Stop recording"]')`);
  assert.equal(await evaluate(`${audio}.paused`), true);
  assert.equal(await evaluate(`${button("Listen to question")}.disabled`), true);
  checks.push("Starting microphone stops examiner and disables playback");
  await evaluate(`document.querySelector('button[aria-label="Stop recording"]').click()`);
  await wait(`!!document.querySelector('button[aria-label="Start recording"]')`);
  await evaluate(`document.querySelector('#answer-language').value='gu-IN';document.querySelector('#answer-language').dispatchEvent(new Event('change',{bubbles:true}))`);
  await wait(`document.querySelector('#question-heading').textContent.includes('સમજાવો')`);
  await click("Listen to question"); await wait(`!${audio}.paused`);
  checks.push("Gujarati displayed question and real audio");
  await evaluate(`document.querySelector('input[type="checkbox"]').click()`);
  await evaluate(`document.querySelector('#answer-language').value='hi-IN';document.querySelector('#answer-language').dispatchEvent(new Event('change',{bubbles:true}))`);
  await wait(`document.querySelector('#question-heading').textContent.includes('समझाइए') && !${audio}.paused`);
  checks.push("Opt-in automatic Hindi playback after language change");
  await click("Pause question");
  await evaluate(`window.originalPlay=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){return Promise.reject(new DOMException('Blocked by browser','NotAllowedError'))}`);
  await click("Resume question");
  await wait(`document.body.textContent.includes('Your browser blocked playback')`);
  await evaluate(`HTMLMediaElement.prototype.play=window.originalPlay`);
  await click("Listen to question"); await wait(`!${audio}.paused`);
  checks.push("Browser permission rejection is recoverable without new API calls");
  for (const width of [320, 390, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true);
  }
  checks.push("No horizontal overflow at 320, 390, 768 and 1440 pixels");
  assert.deepEqual(exceptions, []);
  assert.equal(requests, 3);
  console.log(JSON.stringify({ checks, requests, exceptions }, null, 2));
} finally {
  writeFileSync("reports/phase3-browser-results.json", JSON.stringify({ checkedAt: new Date().toISOString(), checks, requests, exceptions }, null, 2) + "\n");
  await send("Page.close"); ws.close();
}
