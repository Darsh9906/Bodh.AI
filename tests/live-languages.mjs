// Paid provider verification for candidate app languages. No key or audio is saved.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
if (!process.argv.includes("--live")) throw new Error("Pass --live to test the configured Sarvam account.");
process.loadEnvFile(".env");
const key = process.env.SARVAM_API_KEY?.trim(); if (!key) throw new Error("SARVAM_API_KEY is missing.");
const headers = { "api-subscription-key": key };
const report = { checkedAt: new Date().toISOString(), simulated: false, results: [] };
const candidates = [{ code: "bn-IN", name: "Bengali", script: /[\u0980-\u09FF]/ }, { code: "ta-IN", name: "Tamil", script: /[\u0B80-\u0BFF]/ }];
async function json(response, name) { assert.equal(response.status, 200, `${name}: ${response.status}`); return response.json(); }
for (const candidate of candidates) {
  const result = { language: candidate.name, code: candidate.code, checks: [] };
  try {
    const translated = await json(await fetch("https://api.sarvam.ai/translate", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ input: "Plants need water to grow.", source_language_code: "en-IN", target_language_code: candidate.code, model: "sarvam-translate:v1", mode: "formal" }), signal: AbortSignal.timeout(30000) }), "translate");
    assert.ok(candidate.script.test(translated.translated_text)); result.checks.push("Sarvam Translate returned target script");
    const spoken = await json(await fetch("https://api.sarvam.ai/text-to-speech", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ text: translated.translated_text, language_code: candidate.code, model: "bulbul:v4-flash", speaker: "aparna_en_edtech", pace: 0.95, speech_sample_rate: 24000, output_audio_codec: "wav" }), signal: AbortSignal.timeout(45000) }), "Bulbul");
    const wav = Buffer.from(spoken.audios?.[0] ?? "", "base64"); assert.equal(wav.toString("ascii",0,4), "RIFF"); result.checks.push("Bulbul returned WAV");
    const form = new FormData(); form.append("file", new Blob([wav], { type: "audio/wav" }), "sample.wav"); form.append("model", "saaras:v4"); form.append("language_code", candidate.code); form.append("mode", "codemix");
    const recognized = await json(await fetch("https://api.sarvam.ai/speech-to-text", { method: "POST", headers, body: form, signal: AbortSignal.timeout(45000) }), "Saaras");
    assert.ok(recognized.transcript?.trim()); result.checks.push("Saaras returned nonempty transcript");
    const chat = await json(await fetch("https://api.sarvam.ai/v2/chat/completions", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ model: "sarvam-105b", temperature: 0, reasoning_effort: null, max_tokens: 1000, messages: [{ role: "user", content: `Write a single short sentence about plants in ${candidate.name}, using its native script.` }] }), signal: AbortSignal.timeout(60000) }), "Sarvam 105B");
    assert.ok(candidate.script.test(chat.choices?.[0]?.message?.content ?? "")); result.checks.push("Sarvam 105B returned target script");
  } catch (error) { result.failure = error instanceof Error ? error.message : String(error); process.exitCode = 1; }
  report.results.push(result);
}
writeFileSync("reports/phase6-language-results.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.results));
