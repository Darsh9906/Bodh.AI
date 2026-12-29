# Phase 5 implementation report

Implemented 28 December 2026. Existing static and generated vivas, document upload, speech, transcription, grading, and visual styles remain available.

## Learning loop

After a generated-question assessment, the server records the verified result in the study session. It ranks criteria by earned fraction and selects the weakest. Teach Me Mode requests a short explanation, analogy, hint, and exact source quote. The quote must occur in the stored study block; an invented quote fails closed. The analogy is labelled as additional AI-generated context. Hindi and Gujarati translation uses Sarvam Translate, and Bulbul reads the selected explanation. The audio player shares the existing microphone/examiner gate.

One differently worded follow-up can be generated per original question. Its prompt is checked for length, changed wording, a question form, and overlap with assessed concepts. It inherits the original source blocks, references, and immutable 100-mark rubric; no new score is created at generation time. A single bounded retry handles an invalid model draft. A follow-up cannot spawn another follow-up. The student answers through the existing multilingual recording, transcription, editing, and evaluation flow. Its assessment is labelled assisted because feedback was visible. The final summary compares scores only when criterion IDs and weights match, and shows the assistance status of each attempt. Original independent results remain separate from assisted practice.

The study token scopes assessments, lessons, translations, questions, and audio. Completed assessments, lessons, translations, and follow-ups are recovered from the session store. Duplicate requests reuse these results; concurrent Bulbul requests share one generation. Local hourly budgets limit new paid adaptive calls.

## Sarvam Translate contract

Verified against the [official text translation API reference](https://docs.sarvam.ai/api-reference/text/translate-text?explorer=true) on 28 December 2026. The server calls `POST https://api.sarvam.ai/translate` with `api-subscription-key`, `input`, `source_language_code: en-IN`, `target_language_code: hi-IN` or `gu-IN`, `model: sarvam-translate:v1`, and `mode: formal`. Requests stay under the documented 2,000-character input limit. The client never receives the provider key. Translation failure leaves the English lesson available.

## Verification

`npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass. The full suite has 94 passing tests. New tests cover ownership, weakest-criterion selection, the complete assess → teach → reassess route sequence with controlled provider responses, compatible rubric preservation, duplicate paid-request recovery, fabricated quote rejection, malformed follow-up rejection, and authorized Bulbul playback.

The [live route results](reports/phase5-live-results.json) used the configured Sarvam account and completed the full sequence: a real initial assessment scored 25, a grounded lesson, Hindi translation, Bulbul WAV, a differently worded follow-up, and a real reassessment scored 100 under the same criterion IDs and weights. Repeating the follow-up request returned its existing question. This is a synthetic biology answer, so the score change is a route check, not measured student learning. Earlier live attempts exposed a nonsensical follow-up, an invalid lesson, an invalid audio response, and a grading timeout. Validation, a bounded retry, and audio limits were updated; failed attempts never acquired a fabricated score or source reference. Real browser microphone and mobile checks for Phase 5 remain outstanding.

Study sessions and adaptive results are stored in the server's temporary session directory and expire after 24 hours. The hourly budget and in-flight audio cache are process-local; deployment across multiple server instances needs shared coordination. Model-generated explanations and the semantic equivalence of a follow-up require teacher review for high-stakes use.
