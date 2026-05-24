// packages/gsd-2-extensions/src/shared/brainstorm-types.ts

/** Metadata for a brainstorm session */
export interface BrainstormParams {
  milestoneId: string;
  milestoneTitle: string;
  userInput: string;
  basePath: string;
}

/** Result of a brainstorm session */
export interface BrainstormResult {
  brainstormPath: string;
  contextPath: string;
  confidence: "high" | "medium" | "low";
}

/** Self-answered clarifying question */
export interface ClarifyingQuestion {
  question: string;
  answer: string;
  source: string;
  confidence: "high" | "medium" | "low";
}

/** A proposed approach with trade-offs */
export interface ProposedApproach {
  name: string;
  description: string;
  pros: string[];
  cons: string[];
  effort: "S" | "M" | "L";
  risk: "low" | "medium" | "high";
}

/** Codebase analysis summary */
export interface CodebaseAnalysis {
  projectStructure: string;
  existingPatterns: string[];
  priorRelatedTasks: string[];
  constraintsAndDependencies: string[];
}

/** Confirm decision result */
export interface ConfirmResult {
  approved: boolean;
  rejectCount: number;
  needsDiscussion: boolean;
}
