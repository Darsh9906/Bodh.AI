# Bodh-AI

**Multilingual AI viva practice and adaptive learning**

Bodh-AI turns a student’s notes into an oral exam. Students explain a concept in their own words, check the transcript, and see which parts of their explanation earned credit. A targeted follow-up lets them practise the idea they missed.

**Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Zod · Recharts · Sarvam AI**

[Run locally](#run-locally) · [How grading works](#how-grading-works) · [Architecture](#architecture) · [Testing](#testing)

![Bodh-AI landing page with an animated voice sphere and multilingual sample answer](docs/images/overview.webp)

## The learning experience

1. **Prepare a viva.** Paste notes, upload a PDF or image, or generate a reference from a subject and topic. Review the material, choose a difficulty, and select 3, 5, or 10 questions.
2. **Explain it aloud.** Listen to a question, rate your confidence, then record or upload an answer. Edit the transcript before submitting so a recognition error doesn’t change what gets graded.
3. **Inspect the feedback.** See the marks for each concept alongside evidence from your answer, misconceptions, and missing ideas.
4. **Practise the gap.** Open **Teach Me** for a simpler explanation, an example, a hint, and a passage from your material. Try one reworded question focused on the weakest criterion.
5. **Track progress.** Compare scores with self-reported confidence and revisit weak concepts. The dashboard keeps independent attempts separate from attempts made after feedback.

Viva sessions support **English, Hindi, Gujarati, Bengali, and Tamil**. The document extraction form offers English, Hindi, and Gujarati.

<details>
<summary>View the one-question viva room</summary>

![Backpropagation demo showing question playback, confidence selection, and microphone controls](docs/images/viva.webp)

</details>

## How grading works

Bodh-AI separates the model’s assessment of meaning from the calculation of marks. Each generated question has two 50-mark criteria fixed before the student answers. The backpropagation demo uses five 20-mark criteria.

Sarvam 105B classifies the answer against each criterion. The server checks the returned criterion IDs and verifies quoted evidence against the transcript and rubric. TypeScript then applies fixed partial-credit multipliers. The student’s confidence rating stays out of the grading request.

**Illustrative example**

A student explains how chlorophyll absorbs light but only partly explains how a plant makes glucose.

| Criterion | Classification | Calculation | Marks |
| --- | --- | --- | ---: |
| Light absorption | Correct | 50 × 1.00 | 50 |
| Glucose production | Partial | 50 × 0.50 | 25 |
| **Total** | | | **75 / 100** |

The follow-up targets glucose production and reuses the original rubric. The app labels the new attempt as assisted and preserves the first score. The arithmetic is reproducible for a given classification. The model’s interpretation can still vary.

[Evaluation logic](src/lib/evaluation.ts) · [Scoring rules](src/lib/scoring.ts) · [Adaptive learning](src/lib/adaptive-learning.ts)

## Architecture

The Next.js App Router serves the UI and API routes. The browser handles recording, playback, transcript editing, and local history. Server routes validate requests, call Sarvam AI, and manage study sessions.

| Integration | Responsibility | Implementation |
| --- | --- | --- |
| Document AI | Extract text from PDFs and images through resumable jobs | [Document processing](src/lib/document-ai.ts) |
| Sarvam 105B | Generate questions, classify answers, and produce targeted lessons | [Question generation](src/lib/study-generation.ts) |
| Bulbul | Read questions and explanations aloud | [Speech synthesis](src/lib/speech.ts) |
| Saaras | Transcribe spoken answers, including mixed-language speech | [Transcription](src/lib/sarvam.ts) |
| Sarvam Translate | Translate Teach Me explanations into the selected regional language | [Lesson translation](src/lib/adaptive-learning.ts) |

Powered by [Sarvam AI](https://www.sarvam.ai/).

Two implementation details matter when a student relies on generated material.

- **Source verification.** The [study validator](src/lib/study-schema.ts) checks that each cited excerpt occurs in the referenced block of reviewed notes. It rejects unverifiable references and rubrics whose marks do not total 100.
- **Retry handling.** The [study API](src/app/api/study/route.ts) pairs an idempotency key with a fingerprint of the request. An unchanged retry can recover a completed session on the same server process. Reusing the key with different input returns HTTP 409.

## Run locally

Use Node.js 22 or later and npm. Live AI features require a Sarvam API key with available credits. The landing page and automated test suite work without a key.

```sh
git clone https://github.com/Darsh9906/Bodh.AI.git
cd Bodh.AI
npm ci
```

Copy [.env.example](.env.example) to `.env.local` in the project root and set the server-only key.

```dotenv
SARVAM_API_KEY=your_sarvam_api_key_here
```

Keep the key out of client code and version control. Restart the server after changing the environment file.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Microphone access requires localhost or HTTPS.

| Local page | What to try |
| --- | --- |
| [Quick demo](http://localhost:3000/viva/session) | Practise a fixed backpropagation question without generating a session. Voice and grading actions still use credits. |
| [Prepare a viva](http://localhost:3000/study) | Use the [sample biology notes](tests/study-sample.mjs) for a three-question session. |
| [Viva room](http://localhost:3000/viva/study) | Resume a generated session in the same tab. |
| [My progress](http://localhost:3000/analytics) | Review attempts saved in this browser. |

## Testing

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The [automated tests](tests/) use Node’s test runner and mock external API calls. They cover document validation, transcription, speech synthesis, question generation, grading, adaptive follow-ups, and analytics. The production build may need network access to fetch Geist fonts. Run `npm start` after a successful build to serve it locally.

<details>
<summary>Optional live verification and recorded results</summary>

Live checks consume API credits. For a speech synthesis check, serve the production build on port 3001 with `npm run start -- --port 3001`. In a second terminal, run `node tests/live-speech.mjs --live`. This requests up to three real Bulbul generations.

The repository includes previous checks for [document uploads](reports/phase4b-browser-upload.json), [adaptive reassessment](reports/phase5-live-results.json), [Bengali and Tamil](reports/phase6-language-results.json), and [grading consistency](reports/GRADING_REFINEMENT.md). These runs document specific development checks.

</details>

## Data and deployment limits

- **Input limits.** Reviewed notes must contain 300–12,000 characters. PDF, PNG, and JPEG uploads are limited to 8 MiB and PDFs to 10 pages. Spoken answers are limited to 25 seconds and 10 MiB.
- **Privacy.** Processing sends relevant documents, notes, audio, or reviewed text to Sarvam AI. Avoid sensitive material. Bodh-AI keeps audio in memory and saves reviewed text and up to 50 evaluated attempts in browser storage. People sharing a browser profile can access that history.
- **Session storage.** The browser tab holds a session token. Generated sessions expire after 24 hours. The server stores session and document job data in local temporary directories by default. `BODH_SESSION_DIR` and `BODH_DOCUMENT_DIR` override those paths.
- **Deployment.** The current app has no user accounts. Request limits and retry caches are local to a server process. A public multi-instance deployment needs shared storage, access controls, and coordinated usage limits.
