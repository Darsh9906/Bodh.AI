# Bodh-AI — Phase 2

**Don't just study. Prove you understood.**

Bodh-AI turns reviewed notes, PDFs, images, or AI-generated reference material into a multilingual practice viva. It generates source-linked questions and fixed rubrics, transcribes spoken answers with Saaras, evaluates concepts with Sarvam 105B, speaks questions with Bulbul, and offers Teach Me, translation, follow-up practice, and browser-local learning analytics. Start at `/study`; `/viva/session` remains a one-question backpropagation demo. See [the final-day audit](FINAL_DAY_AUDIT.md) for verification and deployment limits.

Phase 3 adds a Sarvam Bulbul voice examiner using the existing server-only key. Select English, Gujarati or Hindi, then **Listen to question**. Pause, resume and replay reuse cached audio. Optional automatic playback starts after checking the opt-in box. Starting the microphone stops examiner audio. Auto detect applies to the answer and uses English for the question. See [the Phase 3 report](PHASE3_REPORT.md).

To verify real TTS (up to three paid generations), start production on port 3001, then run `node tests/live-speech.mjs --live`. Sanitized results go to `reports/phase3-live-results.json`; real WAV clips go to ignored `.verification/`. API failures never receive substitute audio.

A multilingual practice viva for the Sarvam Year-End Hackathon, **Learn a New Skill** track. Phase 1 contains one intentional static question about backpropagation, real microphone recording, Sarvam speech-to-text, an editable transcript, and local saving of the reviewed answer. Phase 2 adds Sarvam 105B concept evaluation, deterministic scores, confidence reflection, and local attempt history. See [the Phase 2 implementation report](PHASE2_REPORT.md).

## Phase 5: adaptive learning

After a generated viva answer is evaluated, open **Teach me** to see a simple explanation, a real-life example, a hint, and an exact excerpt from the reviewed study material. Hindi and Gujarati explanations use Sarvam Translate; **Listen to explanation** uses Bulbul. **Reassess with new wording** creates one follow-up focused on the lowest-scoring criterion. It keeps the original two-criterion, 100-mark rubric, so scores are comparable. Follow-up attempts are labelled assisted because the student has seen feedback. The original independent assessment is retained separately. The follow-up ends the loop; it cannot generate another follow-up.

See [the Phase 5 report](PHASE5_REPORT.md) for verification and live-provider limits.

## Phase 4: study material to viva

Open `/study` to paste notes, upload a PDF/PNG/JPEG, or create AI-generated reference material from a subject and topic. Review and correct the material, then choose difficulty, examination language, and 3, 5, or 10 questions. Generated questions have source references and fixed marking criteria. The viva at `/viva/study` supports spoken questions, microphone answers, transcription, evaluation, per-question progress, and a final average. The original backpropagation demo remains at `/viva/session`.

Document extraction uses Sarvam Document AI Parse asynchronously. Uploads are limited to 8 MiB and PDFs to 10 pages. Extraction can be resumed in the same browser tab. Study sessions expire after 24 hours; their access token is kept in tab session storage. Notes and documents are sent to Sarvam for processing, so avoid sensitive material. Generated reference material may contain errors and must be reviewed before use.

Phase 4 verification: `npm run typecheck`, `npm run lint`, `npm test` (89 passing), and `npm run build`. The [Phase 4 report](PHASE4_REPORT.md) records live provider and browser checks, including limitations.

## Run locally

Use Node.js 22+ and npm. The repository already includes the required dependencies; no new runtime or development dependencies were added for Phase 1.

```sh
npm install
```

Set the following in the root `.env` or `.env.local` (see `.env.example`). Keep your existing key if it is already configured:

```dotenv
SARVAM_API_KEY=your_sarvam_api_key
```

Never prefix this key with `NEXT_PUBLIC_`. Environment files are ignored by Git; only the placeholder `.env.example` is tracked. Restart the server after changing the key.

```sh
npm run dev
```

Open http://localhost:3000 and select **Enter viva room**, or visit http://localhost:3000/viva/session directly. Microphone recording requires HTTPS or localhost. On Windows PowerShell with restricted script execution, use `npm.cmd` in place of `npm`.

Production:

```sh
npm run build
npm start
```

The existing `next/font/google` setup downloads Geist at build time, so the first build requires access to Google Fonts. Fonts are then self-hosted by Next.js.

## Verify the real Sarvam integration

1. Configure a valid server-side Sarvam key with available credits.
2. Enter the room, select confidence and language, and allow microphone access.
3. Record an explanation, stop (or wait for the 25-second automatic stop), and listen to the playback.
4. Select **Transcribe answer**. The browser sends multipart audio to `/api/transcribe`; the server sends it to Sarvam. Check this request in the browser Network panel: a successful response contains `data.transcript`, `data.languageCode`, and `data.requestId`.
5. Edit the returned transcript, select **Save reviewed answer**, and reload. The reviewed text and session metadata should return; audio should not.
6. Use **Re-record answer → Start fresh** to clear the saved answer and begin again.
7. Repeat with Hindi-English and Gujarati-English speech. Auto detect, Hindi, and Gujarati use `codemix`; English uses `transcribe`.

An independent upload check (replace the file and measured duration):

```sh
curl -X POST http://localhost:3000/api/transcribe -F "file=@answer.wav;type=audio/wav" -F "language=gu-IN" -F "duration=12"
```

Use `curl.exe` on Windows PowerShell. The local route intentionally accepts `language` and `duration` fields; it translates these into Sarvam's contract. Do not send the provider key from the browser or curl client.

## Sarvam contract

Verified against official documentation on 26 December 2026:

- Endpoint: `POST https://api.sarvam.ai/speech-to-text`, native `fetch` and multipart form data.
- Server-only authentication: `api-subscription-key`, read only from `process.env.SARVAM_API_KEY`.
- Model: `saaras:v4`.
- Languages: `unknown`, `en-IN`, `hi-IN`, `gu-IN`.
- `codemix` preserves English words in Latin script and Indic words in their native script. English-only selection uses `transcribe`.
- MediaRecorder MIME codec parameters are removed from the outgoing file part: Sarvam rejects `audio/webm;codecs=opus` but accepts the same bytes as `audio/webm`.
- Sarvam's synchronous limit is 30 seconds. The app stops recording at 25 seconds, allowing 0.5 seconds of browser scheduling tolerance in validation.

Sources: [REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api), [language codes](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/specify-language-codes), [output modes](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/select-output-mode).

## Architecture and files

```text
src/
  app/
    page.tsx                        Minimal entry page
    layout.tsx                      Geist fonts and product metadata
    globals.css                     Design tokens and shared styles
    viva/session/page.tsx           Viva route
    api/transcribe/route.ts         Bounded request parsing and validation
  components/
    layout/
      wordmark.tsx
      session-header.tsx
    viva/
      viva-room.tsx                 Session composition and confirmations
      question-card.tsx
      confidence-selector.tsx
      recorder-panel.tsx
      audio-waveform.tsx            Live analyser data, no simulated bars
      transcript-panel.tsx
      session-sidebar.tsx
      error-notice.tsx
    ui/                             Existing shadcn/ui primitives, reused
  hooks/
    useAudioRecorder.ts             MediaRecorder and resource lifecycle
    useVivaSession.ts               Transcription, reviewed answer, storage
  lib/
    sarvam.ts                      Server-only provider service
    constants.ts                   Question, choices and limits
    validation.ts                  Shared Zod schemas and file validation
    audio-validation.ts            Server-side signatures and WAV duration
  types/
    viva.ts                        Session contracts and future evaluation types
tests/
  transcription.test.mjs            Actual route/service with mocked provider
```

Also updated: `package.json` (check scripts), `.gitignore` (safe env example and temporary verification artifacts), `eslint.config.mjs` (exclude temporary browser artifacts), and this README. Added `.env.example`. Existing `.env`, dependencies, lockfile, Next configuration, and shadcn primitives were preserved.

## Quality checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The automated tests exercise the real route and service, replacing only the upstream fetch. They validate multipart fields, language/mode mappings, container signatures, false WAV duration metadata, oversized streams without Content-Length, MIME normalization, missing/invalid credentials, rate limits, exhausted credits, empty speech, provider failures, and timeouts. These tests do not make paid API calls and are not evidence of a live integration.

Implementation verification on 26 December 2026 received real successful Sarvam responses for both a WAV speech upload and a browser MediaRecorder WebM clip. Isolated Chrome checks passed for 1440/768/390/320px layouts, microphone permission errors and late-permission cleanup, actual waveform activity, playback, automatic 25-second stop, edit/save/restore, upload validation, storage errors, API retries, and resource cleanup. The browser used temporary synthesized speech as its microphone input; it was not a human microphone or mixed-language accuracy test. The production client artifacts were checked for the configured credential and contained none.

Manual browser regression checklist:

- Desktop, tablet, 390px and 320px widths; keyboard confidence selection and dialog focus; reduced-motion preference.
- Permission allowed, denied, unavailable hardware, unsupported browser, and permission allowed after cancellation.
- Live waveform, playback, stop/re-record, automatic stop, tab backgrounding, and exit while recording or transcribing.
- Valid uploads; wrong type; empty/corrupt, >10 MB, and >25-second uploads.
- Real transcription; empty speech; invalid key; rate limit; network failure and retry.
- Edit/save/reload; denied browser storage; exit confirmation; no audio in localStorage.

## Privacy and limits

Audio is held in browser memory for playback and in server memory for the request. Samjha does not write student audio to files, a database, or localStorage, and does not log recordings, transcripts, or credentials. Audio is sent to Sarvam only when the student selects **Transcribe answer**; Sarvam's own processing and retention terms apply. Microphone tracks, AudioContexts, timers, animation frames, and object URLs are released on stop/reset/unmount as appropriate. Pending requests and late microphone permission responses are cancelled or discarded.

Reviewed text, question, confidence, selected/detected language, duration, and save timestamp are stored under `samjha:reviewed-answer:v1` in localStorage. This is one answer per browser profile, not an account or database. It is not encrypted and is visible to other users of that browser profile. Re-recording clears it; browser site-data clearing also removes it.

- The quick demo has one static question. The study workflow supports generated questions, document extraction and browser-local analytics. There is no authentication, shared database or payments.
- Uploads are limited to WAV, MP3, M4A/MP4 audio, WebM, OGG, and FLAC, and must be decodable by the browser to verify duration. Browser codec support varies.
- The server independently verifies WAV duration. For compressed audio it checks size/type/container and client duration; Sarvam performs final decoding and enforces its own 30-second limit. A tampered client can bypass the stricter 25-second duration for compressed containers.
- Auto-stop can be affected by device suspension. Recordings also stop when the tab becomes hidden, and over-limit recordings are rejected rather than sent.
- Real human microphone quality, Safari/iOS behavior, and mixed-language recognition accuracy still need device testing; automated Chrome uses a temporary spoken fixture as microphone input.
- The API is intentionally unauthenticated for this phase. Add hosting-level request limits and usage controls before an unrestricted public deployment; evaluation has a process-local budget of 12 requests/minute and three concurrent requests; this is not a distributed rate limiter.

## Phase 2 evaluation

The grading refinement uses versioned concept-level partial-credit anchors. See [the grading refinement report](reports/GRADING_REFINEMENT.md) for repeated English, Gujarati-English and Hindi-English live results, including failures and remaining variability. Previously saved v2 results remain readable; new evaluations use v3.

Select confidence, record/upload, transcribe, and edit. You can still save a reviewed draft without evaluating. Select **Evaluate my answer** to send reviewed text to Sarvam. Results include concept evidence, marks, gaps, misconceptions, confidence reflection, and one suggested follow-up. **Reattempt question** clears temporary audio and the draft while preserving completed attempts. Reattempts default to assisted after seeing feedback; adjust the checkbox to reflect your actual use of assistance.

The provider is `POST https://api.sarvam.ai/v2/chat/completions`, model `sarvam-105b`, with the existing server-only `SARVAM_API_KEY`. Structured JSON is validated with Zod and exact-source evidence checks. The server applies fixed classification multipliers to five immutable 20-mark criteria. Confidence never enters the evaluator request. Failed evaluations never receive mock scores.

Attempts use `bodh-ai:attempts:v2` and include reviewed text, metadata, confidence, assistance, score, concepts, feedback, rubric version, ID and timestamp. No audio is persisted. Up to 50 results are retained; malformed data is left intact and reported. Clear history using the confirmation in the Viva Room. Drafts retain the Phase 1 format and legacy key migration.

See [PHASE2_REPORT.md](PHASE2_REPORT.md) for files, live sample results, verification, manual testing, and limitations.
