# Focused grading refinement

Verified 27 December 2026. **The instructions are more explicit, but this experiment does not demonstrate reliable grading consistency for short answers.** Sample A was stable; sample B remained variable and sometimes received unsupported conceptual credit. No scores were manually corrected, inflated, averaged in the application, cached to hide variability, or replaced with mock results.

## Why A and B previously both scored 10

The earlier saved live results awarded A `partial` for purpose (10/20) and zero elsewhere. B received `partial` for updates (10/20) and zero elsewhere. Equal totals hid different concept classifications. The old prompt explicitly allowed a high-level claim to be "minimal or partial", while a later instruction called a training-purpose statement minimal. There were no per-concept anchors for resolving this overlap, and no consistent boundary between informal training shorthand and an explicit optimizer misconception. The backend correctly applied the supplied classifications; it was not a numerical scoring bug.

## Changes

- Added server-only `src/lib/grading-guidance.ts`: six non-overlapping intended classification definitions, frozen concept-specific anchors, partial-credit examples, and rules for omissions, contradictions, self-corrections, shorthand and equivalent multilingual meanings.
- `src/lib/evaluation-rubric.ts` now attaches these anchors to every criterion. All five 20-mark weights and all scoring multipliers are unchanged.
- `src/lib/evaluation.ts` sends the same fixed guidance with each independent answer, keeping student data separate from trusted instructions. The ambiguous "minimal or partial" shortcut was removed. Evidence constraints, bounded validation retries, error handling and confidence exclusion remain.
- New results use `backpropagation-v3`. `src/types/viva.ts` and `src/lib/evaluation-schema.ts` retain acceptance of saved v2 results; stored scores are not regraded or overwritten.
- No UI, transcription, confidence-analysis, numerical-scoring, dependencies or environment changes.
- Added repeatable opt-in live runner `tests/live-grading.mjs`, fixed matched inputs in `tests/grading-samples.mjs`, and three automated regressions in `tests/evaluation.test.mjs`.

The intended distinctions are: correct = complete essential relationships; mostly_correct = accurate core with a minor missing relationship; partial = an explained substantive mechanism but an essential relationship absent; minimal = meaningful goal/operation without its mechanism; missing = no conceptual claim; incorrect = an explicit unresolved contradiction of the central mechanism. These are instructions to the model, not deterministic semantic guarantees. Examples teach individual boundaries rather than prescribing outcomes for A, B or C.

## Sampling and verification method

Temperature remains **0**, the documented minimum. It was already 0 before this refinement. No seed, top-p tuning, provider substitution or model change was introduced. Sarvam explicitly states that identical outputs are not guaranteed even at 0. [Official V2 API reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2).

- Model: `sarvam-105b`, rubric `backpropagation-v3`; endpoint `https://api.sarvam.ai/v2/chat/completions`.
- Executed the actual server evaluation service with native network fetch and the existing server-side credential; only the Next server-only import guard is stubbed by the standalone loader. No provider responses were mocked. This experiment does not go through the HTTP route rate limiter or the browser.
- Three round-robin repetitions of each of A/B/C in English, Gujarati-English and Hindi-English: 27 scheduled evaluations. Language labels are experiment metadata and are not sent to the evaluator.
- Fixed test-author translations retain the same claims, omissions and informal wording. Native-speaker review was not available; this is a small consistency probe, not a validated translation benchmark.
- 26/27 successful evaluations; 1 rejected evaluation. 33 actual provider calls, including 6 built-in retries. No failed scheduled evaluation was rerun to obtain a preferred result.
- The first sandbox-only connectivity attempt could not reach the provider and returned NETWORK_ERROR for every input. It is retained separately in ignored `.verification/grading-refinement-network-check.json`; it is not part of the live score statistics.
- Means/ranges below use successful evaluations only. A rejection is not a zero score. Decimal artifacts such as 55.00000000000001 are preserved in raw data and rounded only for report display.
- Source/input SHA-256: `63cbe119a5ed91eb82cf6b6d2e202e9acd300dc0fcf70d45ebff39573981aa55`.
- UTC timestamps: `2026-12-27T11:09:25.231Z` to `2026-12-27T11:11:52.473Z`.

## Scores

| Sample | Language | Scheduled scores (runs 1, 2, 3) | Mean | Range | Valid |
| --- | --- | --- | ---: | --- | --- |
| A | English | 5, 5, 5 | 5 | 5-5 | 3/3 |
| A | Gujarati-English | 5, 5, 5 | 5 | 5-5 | 3/3 |
| A | Hindi-English | 5, 5, 5 | 5 | 5-5 | 3/3 |
| B | English | 55, 25, 20 | 33.33 | 20-55 | 3/3 |
| B | Gujarati-English | 25, 50, 20 | 31.67 | 20-50 | 3/3 |
| B | Hindi-English | 10, 20, 15 | 15 | 10-20 | 3/3 |
| C | English | rejected, 100, 100 | 100 | 100-100 | 2/3 |
| C | Gujarati-English | 100, 100, 100 | 100 | 100-100 | 3/3 |
| C | Hindi-English | 100, 100, 100 | 100 | 100-100 | 3/3 |

## Criterion-level classifications for every scheduled run

Legend: **C** correct, **MC** mostly_correct, **P** partial, **MIN** minimal, **M** missing, **I** incorrect. No accepted run used MC or I. Each criterion is worth 20 marks; the raw JSON includes exact evidence, explanations and earned marks.

| Sample | Language | Run | Purpose | Forward/loss | Chain rule | Backward flow | Updates | Score |
| --- | --- | ---: | --- | --- | --- | --- | --- | ---: |
| A | English | 1 | MIN | M | M | M | M | 5 |
| A | Gujarati-English | 1 | MIN | M | M | M | M | 5 |
| A | Hindi-English | 1 | MIN | M | M | M | M | 5 |
| B | English | 1 | C | P | MIN | P | P | 55 |
| B | Gujarati-English | 1 | MIN | M | M | P | P | 25 |
| B | Hindi-English | 1 | MIN | M | M | M | MIN | 10 |
| C | English | 1 | rejected | rejected | rejected | rejected | rejected | EVALUATION_FAILED |
| C | Gujarati-English | 1 | C | C | C | C | C | 100 |
| C | Hindi-English | 1 | C | C | C | C | C | 100 |
| A | English | 2 | MIN | M | M | M | M | 5 |
| A | Gujarati-English | 2 | MIN | M | M | M | M | 5 |
| A | Hindi-English | 2 | MIN | M | M | M | M | 5 |
| B | English | 2 | MIN | P | M | MIN | MIN | 25 |
| B | Gujarati-English | 2 | C | P | M | P | P | 50 |
| B | Hindi-English | 2 | MIN | M | M | P | MIN | 20 |
| C | English | 2 | C | C | C | C | C | 100 |
| C | Gujarati-English | 2 | C | C | C | C | C | 100 |
| C | Hindi-English | 2 | C | C | C | C | C | 100 |
| A | English | 3 | MIN | M | M | M | M | 5 |
| A | Gujarati-English | 3 | MIN | M | M | M | M | 5 |
| A | Hindi-English | 3 | MIN | M | M | M | M | 5 |
| B | English | 3 | M | P | M | M | P | 20 |
| B | Gujarati-English | 3 | MIN | M | M | MIN | P | 20 |
| B | Hindi-English | 3 | MIN | M | M | M | P | 15 |
| C | English | 3 | C | C | C | C | C | 100 |
| C | Gujarati-English | 3 | C | C | C | C | C | 100 |
| C | Hindi-English | 3 | C | C | C | C | C | 100 |

## What the observations establish

- **A:** 5/100 with purpose minimal and all other concepts missing in all nine trials. This is consistent within this small test set. It does not establish general stability.
- **B:** English mean 33.33 (20-55), Gujarati-English mean 31.67 (20-50), Hindi-English mean 15 (10-20). The largest within-language spread was 35 points; the mean spread across languages was 18.33 points. None of the three repetitions produced an identical B classification vector across all languages. Language equivalence is not established.
- **Unsupported credit remains:** English B run 1 credited chain rule and backward propagation despite neither relationship being expressed. Its purpose explanation inferred loss gradients from weight updates, contrary to the new anchors. Some Gujarati-English B feedback similarly treated updates as evidence of backward gradients. These results passed exact-quote checks because the quotation itself was real, but the semantic interpretation was not justified.
- **C:** all eight accepted outputs scored 100 with every criterion correct, across languages. English run 1 failed verification after two calls; it is retained as a rejection. The service intentionally discards invalid output, so no final criterion labels are reported for that call.
- **C still shows grading generosity:** the answer leaves prediction-versus-target comparison and local-derivative composition implicit. The new anchors distinguish such omissions from fully explained mechanisms, but accepted outputs still labeled everything correct. Stable scores are not proof of rubric adherence.
- A and C were more stable than B in these observations. There was no matched pre-refinement three-run experiment, so this cannot establish a causal reduction in variance relative to v2. The earlier 10/10/100 scores are a historical single-run comparison only.
- No score post-processing was added to force A < B < C. Changes in observed scores came from the model classifications; backend calculation is unchanged.

## Checks and reproduction

- `npm.cmd test`: **45 passed**, including all 15 existing transcription tests and 30 evaluation tests. The added checks cover trusted anchors/student separation, temperature 0, immutable weights/anchors, and v2/v3 compatibility.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run lint`: passed.
- `npm.cmd run build`: passed.
- No UI changes; this turn did not repeat the earlier complete microphone/browser flow. The existing route and transcription regressions remain green.

To repeat the paid live experiment with the configured server key:

```powershell
node tests/live-grading.mjs --live --out=reports/grading-refinement-repeat.json
```

The runner refuses to overwrite an existing report, saves every run incrementally, and records only final educational results, safe error codes and metadata. It never writes credentials or provider reasoning. The generated raw results are in [grading-refinement-results.json](grading-refinement-results.json). Exact sample texts, including translations, are also in [grading-samples.mjs](../tests/grading-samples.mjs).

## Remaining work

The focused instruction refinement is implemented, but short-answer grading consistency is **not solved**. Before treating the scores as reliable assessment, establish a teacher-reviewed multilingual holdout set, measure criterion agreement and unsupported-credit rates, and evaluate a separate semantic evidence-verification step. Do not silently compensate with keyword rules, favorable score selection or score floors. Keep the existing AI-practice disclaimer and human-review path. Three repetitions and nine authored inputs cannot quantify population-level fairness or grading accuracy.
