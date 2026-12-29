# Phase 3: Sarvam Bulbul AI Voice Examiner

Implemented and verified on 27 December 2026. Existing uncommitted Phase 3 work was preserved, reviewed and completed. No dependencies, environment variables, scoring rubric, transcription service or design tokens were changed.

## Provider

Sarvam identifies `bulbul:v4-flash` as its latest recommended model without a beta designation. This account successfully generated speech with it in all three required languages. Explicit selection avoids the API's v3 default. Supported languages are Hindi, English, Bengali, Gujarati, Kannada, Marathi, Punjabi, Tamil, Telugu, Malayalam and Odia. [Official model documentation](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul).

The service calls `POST https://api.sarvam.ai/text-to-speech` with `api-subscription-key` from the existing `SARVAM_API_KEY`. Settings: language_code en-IN/gu-IN/hi-IN, speaker aparna_en_edtech, pace 0.95, temperature 0.3, 24000 Hz, WAV, preprocessing false. REST accepts 2500 characters; documented pace range is 0.5–2, temperature 0.01–1, pitch -0.5–0.5 and loudness 0.1–2.5. Pitch and loudness retain defaults. Base64 audio responses are validated before returning bytes. [Official API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert).

The speaker is a documented educational persona and was accepted for all three languages. Native-speaker review is still needed for pronunciation and accent quality. [Official voice catalog](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices).

## Implementation

- `/api/speak` accepts only a known question ID and supported language. Custom text, models and speakers are rejected. Authored translations supply both displayed and spoken questions. The assessment ID and rubric remain unchanged; no rubric hints are spoken.
- Existing UI primitives provide listen, replay, pause/resume, cancellation, loading/error states and opt-in automatic playback. Browser playback denial offers manual retry with cached audio.
- Synchronous ownership excludes examiner playback while microphone permission or recording is active. Starting recording stops examiner audio. Student-answer playback stops the examiner; examiner playback pauses other audio. Cancellation removes the old source and discards stale fetch results.
- Server cache: six-hour TTL, 12 entries, shared pending requests. Browser cache: six-hour TTL, six object URLs, released on unmount. Cache keys include language and version; server keys also include actual text and synthesis settings. Failures are not cached and there are no automatic paid retries.
- Route protections: 4 KiB JSON limit, read timeout, origin checks, strict schema, bounded upstream response, provider timeout, six generation attempts/minute and three concurrent generations per process. Credentials and raw provider errors are never returned. Audio responses use private/no-store and nosniff.
- Missing key, unsupported inputs, access failure, insufficient credits (402), rate limiting, timeout, malformed audio and network errors remain recoverable. No runtime simulated success or fallback audio exists.

## Verification

All 66 tests pass, including the existing Phase 1/2 tests and 21 speech tests. TypeScript, ESLint and production build pass. Installed Next.js route-handler and client-component guides were read before edits. The initial build's existing Google Fonts downloads were blocked by the sandbox; the network-enabled build succeeded.

[Live results](reports/phase3-live-results.json), using the production HTTP route and actual configured credentials:

| Language | HTTP | Audio | Duration | First request | Identical repeat |
| --- | --- | --- | --- | --- | --- |
| English | 200 | 24 kHz WAV | 4.861 s | 2315 ms | 10 ms |
| Gujarati | 200 | 24 kHz WAV | 6.613 s | 1669 ms | 6 ms |
| Hindi | 200 | 24 kHz WAV | 5.872 s | 1599 ms | 5 ms |

The first sandbox-only attempt returned NETWORK_ERROR. After approved network access, real generations succeeded. The live script validates WAV structure, duration, sample rate and repeated bytes; French is rejected. It never mocks fetch. Real audio is saved under ignored `.verification/`.

[Browser results](reports/phase3-browser-results.json): actual WAV decoding; listen/pause/resume/replay; no automatic request before interaction; Gujarati display; opt-in Hindi playback; microphone exclusion; browser-denial recovery; no horizontal overflow at 320/390/768/1440 pixels. Three speech requests cover three languages; replay/resume/recovery make no additional calls. No browser exceptions. Chrome uses a fake microphone device. The denial test deliberately rejects the browser play method, without fabricating Sarvam responses. Unit fixtures are isolated test doubles, not evidence of a live API.

Repeat with `npm run build`, `npm run start -- --port 3001`, then `node tests/live-speech.mjs --live`. For browser checks, launch a disposable headless Chrome profile with debugging on port 9222 and fake media-device permission flags, then run `node tests/browser-speech.mjs`. This browser script clears local storage in that disposable profile.

## Files

New Phase 3 files, including work already present at the start:

- `src/app/api/speak/route.ts`: HTTP validation and audio response.
- `src/lib/speech.ts`: server-only provider integration and cache.
- `src/lib/question-speech.ts`: translations, schemas and audio ownership.
- `src/hooks/useQuestionVoice.ts`: playback lifecycle and browser cache.
- `src/components/viva/question-voice-controls.tsx`: controls and opt-in playback.
- `tests/speech.test.mjs`, `tests/live-speech.mjs`, `tests/browser-speech.mjs`.
- `reports/phase3-live-results.json`, `reports/phase3-browser-results.json`, `PHASE3_REPORT.md`.

Modified: `src/components/viva/question-card.tsx`, `src/components/viva/recorder-panel.tsx`, `src/components/viva/viva-room.tsx`, `src/hooks/useAudioRecorder.ts`, `README.md`. Environment files, package files, existing Phase 1/2 tests and evaluator code remain unchanged. No redesign was performed.

## Remaining limitations

- One authored question. Additional questions require equivalent translations and a speech-version update. Auto detect reads English because no student speech exists yet to infer language.
- Cache and rate budgets are process-local and reset on restart/cold start. The existing app has no authentication; origin checks are not authentication. Public multi-instance deployment needs shared usage limits and caching to cap account-wide spend.
- Browser policies may require another playback click. Safari/iOS, physical microphone/speaker interaction and native-speaker pronunciation review remain manual checks.
- Live verification confirms account access, not exhausted-credit or invalid-key behavior; isolated tests cover those errors. No new paid transcription/evaluation experiment was performed; their regression suites pass.
- The app stores examiner audio in memory and does not persist student audio.
