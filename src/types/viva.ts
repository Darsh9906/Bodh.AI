export type Confidence = "very-confident" | "somewhat-confident" | "unsure" | "dont-know";
export type LanguageCode = "unknown" | "en-IN" | "hi-IN" | "gu-IN" | "bn-IN" | "ta-IN";
export type RecorderStatus = "idle" | "requesting" | "recording" | "stopping" | "ready" | "error";
export type TranscriptionStatus = "idle" | "processing" | "success" | "error";

export type ErrorCode =
  | "PERMISSION_DENIED" | "UNSUPPORTED_BROWSER" | "MICROPHONE_UNAVAILABLE"
  | "RECORDING_ERROR" | "INVALID_AUDIO" | "INVALID_REQUEST" | "FILE_TOO_LARGE"
  | "EMPTY_SPEECH" | "INVALID_API_KEY" | "NOT_CONFIGURED" | "RATE_LIMIT"
  | "QUOTA_EXCEEDED" | "NETWORK_ERROR" | "TIMEOUT" | "SERVER_ERROR" | "EVALUATION_FAILED";

export interface VivaError { code: ErrorCode; message: string }
export interface AudioRecording { file: File; url: string; duration: number }
export interface Transcription { transcript: string; languageCode: string | null; requestId: string | null }
export type TranscriptionResponse = { data: Transcription } | { error: VivaError };

export interface VivaQuestion {
  id: string;
  subject: string;
  topic: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  prompt: string;
  source: "static" | "generated";
  sourceReferences?: string[];
  focusConceptId?: ConceptId;
  baseQuestionId?: string;
}

export interface ReviewedAnswer {
  version: 1;
  questionId: string;
  question: string;
  confidence: Confidence;
  selectedLanguage: LanguageCode;
  detectedLanguage: string | null;
  transcript: string;
  durationSeconds: number;
  savedAt: string;
}

export type ConceptId = "purpose" | "loss" | "chain-rule" | "backward-flow" | "updates";
export type Classification = "correct" | "mostly_correct" | "partial" | "minimal" | "missing" | "incorrect";
export interface ConceptEvaluation {
  conceptId: string; classification: Classification; studentEvidence: string | null;
  explanation: string; missingUnderstanding: string | null; misconception: string | null;
  referenceEvidence: string | null; needsReview: boolean;
}
export interface ScoredConcept extends ConceptEvaluation { name: string; maximumMarks: number; earnedMarks: number; isMisconception: boolean }
export interface AnswerEvaluation {
  id: string; questionId: string; evaluatedAt: string; model: "sarvam-105b";
  rubricVersion: "backpropagation-v2" | "backpropagation-v3" | "generated-v1"; score: number; concepts: ScoredConcept[];
  strengths: string[]; knowledgeGaps: string[]; misconceptions: string[];
  overallFeedback: string; suggestedFollowUpQuestion: string;
}
export interface EvaluatedAttempt {
  version: 2; originalTranscript: string | null; transcript: string; questionId: string;
  subject: string; topic: string; assisted: boolean;
  confidence: Confidence; selectedLanguage: LanguageCode; detectedLanguage: string | null;
  durationSeconds: number; evaluation: AnswerEvaluation;
}
export type EvaluationStatus = "idle" | "processing" | "success" | "error";
export type EvaluationResponse = { data: AnswerEvaluation } | { error: VivaError };
export interface QuestionGenerationRequest { materialId: string; topic: string; language: LanguageCode }
