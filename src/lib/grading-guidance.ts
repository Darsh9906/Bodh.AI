import "server-only";
import type { Classification, ConceptId } from "@/types/viva";

export const RUBRIC_VERSION = "backpropagation-v3" as const;

// Semantic anchors, not keyword rules. These are fixed before seeing an answer.
export const CLASSIFICATION_GUIDANCE = Object.freeze({
  correct: "All essential relationships for this criterion are demonstrated accurately. Accept equivalent everyday explanations and clear implications; do not demand the reference's exact wording or optional elaboration.",
  mostly_correct: "The central mechanism is accurate and connected, with exactly a minor missing relationship or minor imprecision. Do not use this for a missing central mechanism.",
  partial: "At least one substantive mechanism or relationship is explained correctly, but an essential relationship is absent or incomplete. Merely naming a goal, operation or technical term is not partial understanding.",
  minimal: "A relevant, meaningful claim identifies a goal, operation or direction, but does not explain the mechanism. Distinguish this from an isolated list of keywords and from silence.",
  missing: "No relevant conceptual claim is expressed for this criterion. A bare keyword list without a claim is missing. An incomplete but meaningful claim must instead receive the appropriate nonzero classification.",
  incorrect: "An explicit, uncorrected claim contradicts this criterion's central mechanism. Silence, lack of detail, or informal shorthand alone is not incorrect. If correct and contradictory central claims coexist without resolution, use incorrect and needsReview=true; do not average them.",
} satisfies Record<Classification, string>);

type CreditAnchors = Readonly<Record<Exclude<Classification, "missing" | "incorrect">, string>>;
export const CONCEPT_ANCHORS: Readonly<Record<ConceptId, CreditAnchors>> = Object.freeze({
  purpose: Object.freeze({
    minimal: "Identifies learning/training, improving predictions, or reducing error as the goal, without explaining gradient computation.",
    partial: "Says backpropagation computes gradients or parameter sensitivities, but does not connect those sensitivities to loss and training.",
    mostly_correct: "Connects gradients of loss to parameters, but leaves their use in learning implicit rather than connecting them to improvement or an update.",
    correct: "Connects loss gradients/parameter sensitivity to learning or improved predictions. A gradient explanation followed by a loss-reducing update demonstrates this even without a separate purpose sentence. Efficiency need not be explicitly mentioned.",
  }),
  loss: Object.freeze({
    minimal: "Makes a meaningful claim about calculating prediction error/loss, without explaining either forward prediction or comparison with a target.",
    partial: "Explains forward prediction OR prediction-versus-target comparison, but not their connection. An unexplained claim that backpropagation calculates error does not establish either mechanism.",
    mostly_correct: "Connects a forward prediction/pass to the subsequent loss calculation, but omits what is compared to obtain the loss.",
    correct: "Explains forward prediction followed by comparing prediction with target using a loss/error measure. No particular loss formula is required.",
  }),
  "chain-rule": Object.freeze({
    minimal: "Says the chain rule is used to obtain gradients, without explaining how derivatives are connected.",
    partial: "Explains combining local derivatives through successive operations, but does not connect that combination to the loss sensitivity of an earlier parameter.",
    mostly_correct: "Connects the chain rule across layers to loss gradients for parameters, with the composition of local effects only implicit.",
    correct: "Explains how local derivative/effect relationships compose across layers to obtain the loss sensitivity of a parameter. An everyday linked-effects explanation is sufficient; equations and the words chain rule are optional.",
  }),
  "backward-flow": Object.freeze({
    minimal: "States that an error signal or gradients move backward, without explaining what that accomplishes.",
    partial: "Identifies gradients moving from the output/loss toward earlier layers, but does not connect this to gradients for parameters.",
    mostly_correct: "Connects backward gradient propagation to parameter gradients, but leaves its output/loss starting point implicit.",
    correct: "Explains propagating loss derivatives backward through layers to obtain each parameter's gradient. A loss-to-parameter backward explanation establishes direction; explicit branching/accumulation is optional for this introductory question.",
  }),
  updates: Object.freeze({
    minimal: "Says weights change to improve predictions/reduce error, but gives no gradient-based update relationship.",
    partial: "Explains that computed gradients guide parameter changes, but leaves both the descent direction and learning-rate role unexplained.",
    mostly_correct: "Explains gradients guiding descent, with either the direction or learning-rate step size omitted, while the other is clear. Backpropagation/optimizer roles must not be explicitly conflated.",
    correct: "Distinguishes gradient calculation from the optimizer's parameter change, using the negative gradient and a learning-rate step size. A clear verbal description of these relationships is sufficient without an update equation.",
  }),
});

export const GRADING_DECISION_RULES = `Apply the six definitions and the criterion-specific anchors consistently. Evaluate each criterion from the whole answer independently, then return only concise evidence-based justifications, not a reasoning trace.
Match demonstrated relationships, not the number of keywords, sentences or reference details. A single clause can support several criteria only when it actually expresses each relationship. Do not infer the chain rule or backward flow merely from the word backpropagation.
Choose the highest anchor whose required relationships are supported, not the highest plausible interpretation. Do not move a borderline answer upward to be encouraging. If ambiguity changes the anchor, set needsReview=true and explain the ambiguity concisely. Do not invent missing mechanisms.
Informal statements that backpropagation helps change weights or calculates error can describe the overall training workflow. They earn only the relationships actually stated; do not automatically label them incorrect. An explicit assertion that backpropagation directly replaces weights with errors, is itself the optimizer, or avoids gradient computation contradicts the mechanism. A clear self-correction supersedes a retracted error.
Each explanation must say which relationship is demonstrated and which required relationship is absent, if any. missingUnderstanding should name the absent relationship for incomplete concepts. misconception is null for omissions and informal shorthand; use it for a specific incorrect claim. Keep feedback consistent with the classifications.
Apply exactly the same anchors to English, Gujarati, Hindi, romanized forms and code-mixing. Translate meaning internally without changing quoted evidence. Do not reward formal English terminology or penalize informal local-language equivalents.
Examples below illustrate individual concept boundaries, not complete answers, required phrases or total scores:
- Purpose: 'It helps the model learn from mistakes' identifies a goal (minimal); 'it computes sensitivity for the adjustable parameters' identifies a mechanism without loss or use (partial).
- Loss: 'A prediction is compared with the correct label to obtain an error measure' explains comparison but not a forward pass (partial). 'The layers produce a prediction, then a loss measures its difference from the target' connects both (correct).
- Chain rule: 'Multiply the effect of one intermediate quantity on the next, continuing to find how a weight changes final loss' explains composition (correct) without requiring a formula.
- Updates: 'The gradient tells us how to change a parameter' gives gradient guidance alone (partial). 'After gradients are computed, the optimizer moves parameters opposite those gradients' gives descent but omits step size (mostly_correct). 'Replace each weight by the loss value' is a central contradiction (incorrect).
- A bare list such as 'loss, gradient, learning rate' does not explain any relationship (missing for the corresponding criteria).
Do not quote these examples as student evidence. Never target a particular total score or compare the student with other samples.`;
