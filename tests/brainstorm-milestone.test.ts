import { describe, it } from "node:test";
import assert from "node:assert";
import {
  generateBrainstormContent,
  extractContextFromBrainstorm,
  detectLowConfidence,
} from "../src/modules/brainstorm-milestone.js";
import type { BrainstormParams, CodebaseAnalysis, ProposedApproach } from "../src/shared/brainstorm-types.js";

describe("generateBrainstormContent", () => {
  const params: BrainstormParams = {
    milestoneId: "M001",
    milestoneTitle: "Build Login API",
    userInput: "Add user authentication with JWT",
    basePath: "/tmp/test-project",
  };

  const analysis: CodebaseAnalysis = {
    projectStructure: "Express.js app with src/routes/, src/services/, src/models/",
    existingPatterns: ["REST controllers", "Mongoose models", "JWT middleware"],
    priorRelatedTasks: ["WSYS-T03: Add password hashing"],
    constraintsAndDependencies: ["Requires bcrypt, jsonwebtoken packages"],
  };

  const approaches: ProposedApproach[] = [
    {
      name: "JWT with httpOnly cookies",
      description: "Store JWT in httpOnly cookie for CSRF protection",
      pros: ["CSRF safe", "No XSS token leak", "Standard pattern"],
      cons: ["Requires cookie config", "Cross-origin complexity"],
      effort: "M",
      risk: "low",
    },
    {
      name: "JWT in Authorization header",
      description: "Standard Bearer token approach",
      pros: ["Simple", "Works with any client", "No cookie config"],
      cons: ["XSS risk if stored in localStorage", "Manual token refresh"],
      effort: "S",
      risk: "medium",
    },
  ];

  it("generates BRAINSTORM.md with all sections", () => {
    const content = generateBrainstormContent(params, analysis, approaches, 0);

    assert.ok(content.includes("# Brainstorm: Build Login API"));
    assert.ok(content.includes("## 1. Context Exploration"));
    assert.ok(content.includes("## 2. Clarifying Questions (Self-Answered)"));
    assert.ok(content.includes("## 3. Approaches & Trade-offs"));
    assert.ok(content.includes("### Approach A: JWT with httpOnly cookies"));
    assert.ok(content.includes("### Approach B: JWT in Authorization header"));
    assert.ok(content.includes("## 4. Recommended Design"));
    assert.ok(content.includes("## 5. Context Draft (for approval)"));
  });

  it("includes codebase analysis in context exploration", () => {
    const content = generateBrainstormContent(params, analysis, approaches, 0);

    assert.ok(content.includes("Express.js app with src/routes/"));
    assert.ok(content.includes("REST controllers"));
    assert.ok(content.includes("WSYS-T03: Add password hashing"));
    assert.ok(content.includes("Requires bcrypt, jsonwebtoken packages"));
  });

  it("includes effort and risk for each approach", () => {
    const content = generateBrainstormContent(params, analysis, approaches, 0);

    assert.ok(content.includes("**Effort:** M"));
    assert.ok(content.includes("**Risk:** low"));
    assert.ok(content.includes("**Effort:** S"));
    assert.ok(content.includes("**Risk:** medium"));
  });

  it("includes confidence level in output", () => {
    const content = generateBrainstormContent(params, analysis, approaches, 0);

    assert.ok(content.includes("**Confidence:** high"));
  });

  it("marks low confidence when analysis is empty", () => {
    const emptyAnalysis: CodebaseAnalysis = {
      projectStructure: "",
      existingPatterns: [],
      priorRelatedTasks: [],
      constraintsAndDependencies: [],
    };

    const content = generateBrainstormContent(params, emptyAnalysis, approaches, 0);

    assert.ok(content.includes("**Confidence:** low"));
  });

  it("includes rejection count when rejectCount > 0", () => {
    const content = generateBrainstormContent(params, analysis, approaches, 3);

    assert.ok(content.includes("**Rejections:** 3"));
  });

  it("handles empty approaches array", () => {
    const content = generateBrainstormContent(params, analysis, [], 0);

    assert.ok(content.includes("No approaches generated — insufficient context."));
    assert.ok(content.includes("Unable to generate context draft — insufficient context."));
    assert.ok(!content.includes("### Approach A"));
  });

  it("uses provided timestamp instead of current time", () => {
    const content = generateBrainstormContent(params, analysis, approaches, 0, "2026-01-01T00:00:00.000Z");

    assert.ok(content.includes("**Generated:** 2026-01-01T00:00:00.000Z"));
  });
});

describe("extractContextFromBrainstorm", () => {
  const brainstormMd = `# Brainstorm: Test

## 4. Recommended Design
Use JWT with httpOnly cookies.

## 5. Context Draft (for approval)
# Context: Test

## Goal
Add authentication

## Scope
- In: JWT auth
- Out: OAuth

## Technical Approach
httpOnly cookies

## Constraints
None

## Success Criteria
Users can login
`;

  it("extracts CONTEXT.md from section 5", () => {
    const context = extractContextFromBrainstorm(brainstormMd);

    assert.ok(context.includes("# Context: Test"));
    assert.ok(context.includes("## Goal"));
    assert.ok(context.includes("Add authentication"));
    assert.ok(context.includes("## Success Criteria"));
  });

  it("returns empty string if section 5 missing", () => {
    const result = extractContextFromBrainstorm("# Brainstorm: Test\n\nNo section 5");
    assert.strictEqual(result, "");
  });
});

describe("detectLowConfidence", () => {
  it("returns true when analysis is mostly empty", () => {
    const analysis: CodebaseAnalysis = {
      projectStructure: "",
      existingPatterns: [],
      priorRelatedTasks: [],
      constraintsAndDependencies: [],
    };

    assert.strictEqual(detectLowConfidence(analysis), true);
  });

  it("returns false when analysis has content", () => {
    const analysis: CodebaseAnalysis = {
      projectStructure: "src/ with routes and services",
      existingPatterns: ["REST", "JWT"],
      priorRelatedTasks: ["T01"],
      constraintsAndDependencies: ["bcrypt"],
    };

    assert.strictEqual(detectLowConfidence(analysis), false);
  });

  it("returns true when exactly 1 field has content (boundary)", () => {
    const analysis: CodebaseAnalysis = {
      projectStructure: "src/",
      existingPatterns: [],
      priorRelatedTasks: [],
      constraintsAndDependencies: [],
    };

    assert.strictEqual(detectLowConfidence(analysis), true);
  });

  it("returns false when exactly 2 fields have content (boundary)", () => {
    const analysis: CodebaseAnalysis = {
      projectStructure: "src/",
      existingPatterns: ["REST"],
      priorRelatedTasks: [],
      constraintsAndDependencies: [],
    };

    assert.strictEqual(detectLowConfidence(analysis), false);
  });
});
