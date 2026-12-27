# Phase 2 implementation report

This records the original Phase 2 verification. The subsequent focused grading refinement and its repeatability measurements are in [GRADING_REFINEMENT.md](reports/GRADING_REFINEMENT.md).

Verified 27 December 2026. Phase 1 recording, uploads, transcription, editable draft saving, and original tests remain in place. No dependencies or environment variables were added. Existing uncommitted work was preserved.

## Files

Created in this implementation:
- `src/lib/scoring.ts`: weighted classification scoring, confidence reflection, performance labels, percentage-point improvement.
- `src/components/viva/evaluation-panel.tsx`: evaluation action, reusable results, evidence details, confidence bars, reattempt comparison, history and clear confirmation.
- `tests/evaluation.test.mjs`: 27 evaluation, scoring, storage, validation and route tests.
- `PHASE2_REPORT.md`: this report.

Completed or modified existing workspace files:
- `src/lib/evaluation-rubric.ts`: frozen five-criterion, 100-mark reference rubric with optimizer/backpropagation distinction.
- `src/lib/evaluation-schema.ts`: six classifications, strict request/model/result/history validation, consistent stored scores.
- `src/lib/evaluation.ts`: server-only Sarvam V2 evaluation, source-constrained quotations, semantic classifications, bounded retries and sanitized errors.
- `src/app/api/evaluate/route.ts`: request size/read-time bounds, origin checks, concurrent duplicate suppression and process-local usage budget.
- `src/lib/questions.ts`: only the requested existing question; no interactive adaptive examination.
- `src/types/viva.ts`: evaluation and attempt contracts.
- `src/lib/attempt-storage.ts`: validated append-only results, idempotent saving, safe corruption/capacity handling, history clearing.
- `src/hooks/useVivaSession.ts`: evaluation lifecycle, draft preservation, assistance metadata, newest-draft restoration, immutable completed attempts and reattempts.
- `src/components/viva/viva-room.tsx`: connects evaluation/history, safe recording reset, preserves completed results.
- `src/components/viva/transcript-panel.tsx`: prevents edits during evaluation or after completion; reattempt creates a new answer.
- `src/components/viva/session-sidebar.tsx`: updated workflow and data-use explanation.
- `README.md`: Phase 2 usage and architecture notes.

The existing recording hook, transcription service and route, landing page, environment files, package files and dependencies were not changed by this implementation.

## Actual Sarvam contract

- `POST https://api.sarvam.ai/v2/chat/completions`
- Model: `sarvam-105b`; native server-side fetch; `api-subscription-key` from existing `SARVAM_API_KEY`.
- `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`.
- Temperature 0, `reasoning_effort: null`, maximum 6,000 output tokens, one 60-second total timeout, at most two upstream calls. Retry only transient 5xx or unverifiable output; credentials, credits and provider rate errors fail immediately.
- Only final JSON content is read. Provider reasoning is neither displayed nor persisted.
- Trusted reference/rubric is in the system message. Student text is separate untrusted data. Confidence is never sent.
- Evidence choices are exact sentence/chunk spans from the answer; reference choices are exact supplied explanations. This constrains quotations, not academic classifications. Zod and source checks reject invalid, duplicate, unknown, missing or ungrounded criteria.
- Backend weights: correct 1, mostly_correct .75, partial .5, minimal .25, missing/incorrect 0. No intermediate rounding. The five criteria each carry 20 marks.

Verified against [official V2 reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2) and [Token Factory guide](https://docs.sarvam.ai/api/token-factory/chat-completions).

## Live evaluation results

Genuine successful HTTP 200 responses were received through the application's production `/api/evaluate` route with the configured credentials:

| Sample | Score | Observed classifications |
| --- | ---: | --- |
| A: training neural networks only | 10/100 | Purpose partial; remaining criteria missing |
| B: error and weight updates | 10/100 | Updates partial; remaining criteria missing |
| C: forward loss, chain rule, backward gradients, optimizer and learning rate | 100/100 | All five correct |

The model clearly distinguished C from the short answers, but did not numerically distinguish A and B in this run. Repeated calls varied, including an A score of 0 in the browser run. These are observed responses, not hardcoded expected classifications or stable grading guarantees. Further teacher-reviewed calibration is recommended. Early calls that copied reference text into student evidence were rejected; source-constrained structured output was added before the successful final sample run. No fallback/mock scores were shown.

Local ignored verification artifacts include `.verification/phase2-live.json`, browser screenshots, and the live/browser scripts. They contain only synthetic test answers and public educational feedback, not keys or internal reasoning.

## Verification

- 42 automated tests: 15 existing transcription tests and 27 new evaluation tests.
- TypeScript, ESLint and production build checked.
- Isolated headless Chrome used a temporary Windows-synthesized speech fixture as its microphone; Sarvam transcription and evaluation were real.
- Browser flow passed: record, stop/playback availability, transcribe, edit, save draft, evaluate, view results, reattempt, transcribe/edit/evaluate again, compare scores, restore history on reload, and clear history.
- Responsive overflow checks passed at 1440, 768, 390 and 320 pixels; no browser runtime exceptions in the successful run.
- Earlier live validation failure also verified that the browser kept the edited answer and offered retry without a fabricated score.

## Environment and manual testing

Only `SARVAM_API_KEY` is required. Keep it server-side in the existing `.env` or `.env.local`; restart after changes. No public credential variable is used.

1. Run `npm.cmd run dev` and open `/viva/session` on localhost.
2. Choose confidence/language; record up to 25 seconds or upload supported audio. Transcribe with valid Sarvam credits.
3. Edit the transcript, optionally save the draft, and indicate any assistance.
4. Select **Evaluate my answer**. Observe the real waiting state, expandable evidence, marks, feedback, follow-up and confidence gap.
5. Select **Reattempt question**, confirm **Start fresh**, and provide a stronger answer. Previous results remain; the new result displays improvement in percentage points. Assistance defaults on after feedback.
6. Reload to check saved results. Use **Clear locally saved history** and confirm to delete history. Draft saving remains separate.
7. Check denied microphone access, unavailable network, empty answers, corruption/storage denial, and narrow/mobile layouts. Failed evaluations preserve the reviewed text.

## Limits and recommended next steps

- Practice feedback is AI-generated. Exact quotation checks cannot prove semantic judgment is correct. Confidence comparison is a simple heuristic, not a psychological assessment.
- English samples and synthesized English browser audio were tested live. Hindi, Gujarati, code-mixing, real human microphones and Safari still need device/language testing.
- Basic evaluation protection is process-local: 12 requests/minute, three concurrent evaluations and identical in-flight suppression. It resets on process restart and does not coordinate replicas. Add hosting-level/distributed limits before unrestricted public deployment. The existing transcription endpoint is unchanged.
- History is local, unencrypted and limited to 50 attempts/4 MB. It is not an account-backed database. Malformed prior schemas are preserved, reported and can be cleared. Simultaneous writes from separate tabs are not a transactional database.
- The 25-second recording limit comes from Phase 1 and can constrain detailed answers; reviewed transcripts can be edited up to 12,000 characters.
- Next: teacher-reviewed multilingual calibration with prompt-injection examples, real device testing, then shared usage controls. PDF processing, authentication, Supabase, TTS, analytics and interactive adaptive examination remain outside this phase.
