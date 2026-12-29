import "server-only";
import { CONCEPT_ANCHORS } from "@/lib/grading-guidance";
import type { ConceptEvaluation, ConceptId, VivaQuestion } from "@/types/viva";
export interface RubricCriterion { readonly conceptId: string; readonly name: string; readonly description: string; readonly maximumMarks: number; readonly expectedUnderstanding: string; readonly referenceExplanation: string; readonly commonMisconceptions: readonly string[]; readonly classificationAnchors: typeof CONCEPT_ANCHORS[ConceptId] }
const criterion = (conceptId: ConceptId, name: string, referenceExplanation: string, misconception: string): RubricCriterion => Object.freeze({ conceptId, name, description: name, maximumMarks: 20, classificationAnchors: CONCEPT_ANCHORS[conceptId], expectedUnderstanding: referenceExplanation, referenceExplanation, commonMisconceptions: Object.freeze([misconception]) });
export const RUBRIC = Object.freeze([
  criterion("purpose", "Purpose and conceptual understanding", "Backpropagation efficiently computes how neural network parameters affect loss, providing gradients used during training to improve predictions.", "Backpropagation is only prediction or memorisation."),
  criterion("loss", "Forward pass and loss calculation", "A forward pass computes predictions through the layers. A loss function compares predictions with targets to measure error before gradients are computed.", "Loss is calculated before any prediction."),
  criterion("chain-rule", "Chain rule", "The chain rule links local derivatives through composed operations to calculate the derivative of loss with respect to each parameter. An equivalent explanation of linked effects is valid without equations.", "Every layer has the same derivative."),
  criterion("backward-flow", "Backward gradient propagation", "Starting at the loss, derivatives propagate backward from output toward earlier layers, computing each parameter's sensitivity and accumulating contributions along paths.", "Raw inputs or updated weights travel backward."),
  criterion("updates", "Gradient-based parameter updates", "Backpropagation computes gradients; an optimizer updates parameters. Gradient descent subtracts the learning rate times the gradient from each parameter. The learning rate controls the update step size.", "Backpropagation itself is an optimizer or gradients replace the weights."),
]);
export function rubricFor(question: VivaQuestion) { if (question.source === "generated" && "rubric" in question) return (question as VivaQuestion & { rubric: RubricCriterion[] }).rubric; if (question.id !== "ann-backpropagation-01") throw new Error("Unknown rubric"); return RUBRIC; }
export function validateEvidence(concepts: ConceptEvaluation[], question: VivaQuestion, transcript: string) {
  const rubric = rubricFor(question);
  return concepts.length === rubric.length && new Set(concepts.map(c => c.conceptId)).size === rubric.length && concepts.every(c => {
    const reference = rubric.find(r => r.conceptId === c.conceptId);
    return !!reference && (c.classification === "missing" ? c.studentEvidence === null : !!c.studentEvidence && transcript.includes(c.studentEvidence))
      && (c.referenceEvidence === null || reference.referenceExplanation.includes(c.referenceEvidence));
  });
}
