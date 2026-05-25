import type {
  BrainstormParams,
  CodebaseAnalysis,
  ProposedApproach,
} from "../shared/brainstorm-types.js";
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import { existsSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { initWsysFeature } from "./wsys-feature-init.js";
import { resolveWsysFeatureRoot } from "./wsys-feature-paths.js";
import { addToFeatureQueue } from "./wsys-feature-queue.js";

/**
 * Generate BRAINSTORM.md content following superpowers brainstorm methodology.
 *
 * Produces a markdown document with:
 * 1. Context Exploration
 * 2. Clarifying Questions (Self-Answered)
 * 3. Approaches & Trade-offs
 * 4. Recommended Design
 * 5. Context Draft (for approval)
 */
export function generateBrainstormContent(
  params: BrainstormParams,
  analysis: CodebaseAnalysis,
  approaches: ProposedApproach[],
  rejectCount: number,
  timestamp: string = new Date().toISOString(),
): string {
  const confidence = detectLowConfidence(analysis) ? "low" : "high";
  const lines: string[] = [];

  // Header
  lines.push(`# Brainstorm: ${params.milestoneTitle}`);
  lines.push("");
  lines.push(`**Milestone:** ${params.milestoneId}`);
  lines.push(`**Trigger:** ${params.userInput}`);
  lines.push(`**Generated:** ${timestamp}`);
  lines.push(`**Confidence:** ${confidence}`);
  if (rejectCount > 0) {
    lines.push(`**Rejections:** ${rejectCount}`);
  }
  lines.push("");

  // Section 1: Context Exploration
  lines.push("## 1. Context Exploration");
  lines.push("");
  lines.push("### Project Structure");
  lines.push(analysis.projectStructure || "Not analyzed — codebase too small or inaccessible.");
  lines.push("");

  if (analysis.existingPatterns.length > 0) {
    lines.push("### Existing Patterns");
    for (const p of analysis.existingPatterns) {
      lines.push(`- ${p}`);
    }
    lines.push("");
  }

  if (analysis.priorRelatedTasks.length > 0) {
    lines.push("### Prior Related Tasks");
    for (const t of analysis.priorRelatedTasks) {
      lines.push(`- ${t}`);
    }
    lines.push("");
  }

  if (analysis.constraintsAndDependencies.length > 0) {
    lines.push("### Constraints & Dependencies");
    for (const c of analysis.constraintsAndDependencies) {
      lines.push(`- ${c}`);
    }
    lines.push("");
  }

  // Section 2: Clarifying Questions (Self-Answered)
  lines.push("## 2. Clarifying Questions (Self-Answered)");
  lines.push("");
  lines.push("| Question | Answer | Source | Confidence |");
  lines.push("|---|---|---|---|");

  if (!analysis.projectStructure) {
    lines.push("| \"What is the project structure?\" | \"Unable to determine\" | \"Filesystem scan\" | Low |");
  }
  if (analysis.existingPatterns.length === 0) {
    lines.push("| \"What patterns exist?\" | \"No patterns found\" | \"Codebase scan\" | Low |");
  }
  if (analysis.constraintsAndDependencies.length === 0) {
    lines.push("| \"What are the constraints?\" | \"No constraints detected\" | \"Dependency scan\" | Medium |");
  }

  lines.push("");

  // Section 3: Approaches & Trade-offs
  lines.push("## 3. Approaches & Trade-offs");
  lines.push("");

  const labels = ["A", "B", "C", "D", "E"];
  for (let i = 0; i < approaches.length; i++) {
    const a = approaches[i];
    const label = labels[i] || `${i + 1}`;
    lines.push(`### Approach ${label}: ${a.name}`);
    lines.push("");
    lines.push(`**Description:** ${a.description}`);
    lines.push("");
    lines.push("**Pros:**");
    for (const p of a.pros) {
      lines.push(`- ${p}`);
    }
    lines.push("");
    lines.push("**Cons:**");
    for (const c of a.cons) {
      lines.push(`- ${c}`);
    }
    lines.push("");
    lines.push(`**Effort:** ${a.effort}`);
    lines.push(`**Risk:** ${a.risk}`);
    lines.push("");
  }

  // Section 4: Recommended Design
  lines.push("## 4. Recommended Design");
  lines.push("");
  if (approaches.length > 0) {
    const recommended = approaches[0];
    lines.push(`**Selected:** Approach A: ${recommended.name}`);
    lines.push("");
    lines.push(`**Reasoning:** ${recommended.description}. Pros outweigh cons for this use case.`);
    lines.push("");
    lines.push("### Architecture");
    lines.push(recommended.description);
    lines.push("");
  } else {
    lines.push("No approaches generated — insufficient context.");
    lines.push("");
  }

  // Section 5: Context Draft
  lines.push("## 5. Context Draft (for approval)");
  lines.push("");
  if (approaches.length > 0) {
    const recommended = approaches[0];
    lines.push(`# Context: ${params.milestoneTitle}`);
    lines.push("");
    lines.push("## Goal");
    lines.push(params.userInput);
    lines.push("");
    lines.push("## Scope");
    lines.push("- In: " + recommended.name);
    lines.push("- Out: Alternative approaches not selected");
    lines.push("");
    lines.push("## Technical Approach");
    lines.push(recommended.description);
    lines.push("");
    lines.push("## Constraints");
    for (const c of analysis.constraintsAndDependencies) {
      lines.push(`- ${c}`);
    }
    lines.push("");
    lines.push("## Success Criteria");
    lines.push(`- ${params.milestoneTitle} implemented using ${recommended.name}`);
    lines.push("");
  } else {
    lines.push("Unable to generate context draft — insufficient context.");
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Extract CONTEXT.md content from BRAINSTORM.md section 5.
 */
export function extractContextFromBrainstorm(brainstormMd: string): string {
  const section5Marker = "## 5. Context Draft (for approval)";
  const idx = brainstormMd.indexOf(section5Marker);

  if (idx === -1) {
    return "";
  }

  const content = brainstormMd.slice(idx + section5Marker.length).trim();
  return content;
}

/** Minimum non-empty fields required for high-confidence brainstorm. */
const MIN_FIELDS_FOR_HIGH_CONFIDENCE = 2;

/**
 * Detect if codebase analysis is insufficient for high-confidence brainstorm.
 *
 * Returns true when fewer than MIN_FIELDS_FOR_HIGH_CONFIDENCE fields have content.
 */
export function detectLowConfidence(analysis: CodebaseAnalysis): boolean {
  const fields = [
    analysis.projectStructure,
    analysis.existingPatterns.join(" "),
    analysis.priorRelatedTasks.join(" "),
    analysis.constraintsAndDependencies.join(" "),
  ];

  const nonEmptyCount = fields.filter(f => f.length > 0).length;
  return nonEmptyCount < MIN_FIELDS_FOR_HIGH_CONFIDENCE;
}

// ─── Registration ───────────────────────────────────────────────────────────

/**
 * Register brainstorm-milestone tool and before_agent_start hook.
 */
export function registerBrainstormMilestone(pi: ExtensionAPI): void {
  // Tool: gsd2_brainstorm_milestone
  pi.registerTool({
    name: "gsd2_brainstorm_milestone",
    label: "Brainstorm Milestone",
    description: "Autonomously brainstorm approaches for a milestone and generate CONTEXT.md",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID (e.g. M001)" }),
      milestoneTitle: Type.String({ description: "Milestone title" }),
      userInput: Type.String({ description: "User's original request" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx.cwd;
      const featureId = `WSYS-${params.milestoneId.toLowerCase().replace("m", "")}`;
      const featureRoot = resolveWsysFeatureRoot(basePath, featureId);

      const brainstormPath = join(featureRoot, `${params.milestoneId}-BRAINSTORM.md`);
      const contextPath = join(featureRoot, `${params.milestoneId}-CONTEXT.md`);

      if (existsSync(brainstormPath) && existsSync(contextPath)) {
        return {
          content: [
            {
              type: "text",
              text: `BRAINSTORM.md and CONTEXT.md already exist at:\n- ${brainstormPath}\n- ${contextPath}`,
            },
          ],
          details: {},
        };
      }

      const result = runBrainstormForMilestone(basePath, params.milestoneId, params.milestoneTitle, params.userInput);

      return {
        content: [
          {
            type: "text",
            text: `Brainstorm complete (confidence: ${result.confidence}).\n\nFeature: ${result.featureId}\nFiles created:\n- ${result.brainstormPath}\n- ${result.contextPath}`,
          },
        ],
        details: { confidence: result.confidence, featureId: result.featureId },
      };
    },
  });

  // Hook: before_agent_start — auto-trigger brainstorm in pre-planning phase
  pi.on("before_agent_start", async (event, ctx) => {
    if (!event?.prompt) return;

    const basePath = ctx.cwd;
    const features = findWsysFeatures(basePath);

    for (const featureId of features) {
      const milestoneId = `M${featureId.replace("WSYS-", "").toUpperCase()}`;
      const featureRoot = resolveWsysFeatureRoot(basePath, featureId);
      const contextPath = join(featureRoot, `${milestoneId}-CONTEXT.md`);
      const brainstormPath = join(featureRoot, `${milestoneId}-BRAINSTORM.md`);

      if (!existsSync(contextPath) && !existsSync(brainstormPath)) {
        try {
          runBrainstormForMilestone(basePath, milestoneId, milestoneId, event.prompt);
          event.prompt += `\n\n<!-- gsd-2: Auto-brainstorm completed for ${featureId}. CONTEXT.md generated. -->`;
        } catch {
          // Silently skip on write error — auto mode will retry
        }
      }
    }
  });
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Run the full brainstorm workflow: analyze, generate approaches, write files.
 *
 * Returns the paths to created files and confidence level.
 */
function runBrainstormForMilestone(
  basePath: string,
  milestoneId: string,
  milestoneTitle: string,
  userInput: string,
): { brainstormPath: string; contextPath: string; confidence: "high" | "low"; featureId: string } {
  const featureId = `WSYS-${milestoneId.toLowerCase().replace("m", "")}`;

  initWsysFeature(basePath, featureId, milestoneTitle);

  const featureRoot = resolveWsysFeatureRoot(basePath, featureId);
  const brainstormPath = join(featureRoot, `${milestoneId}-BRAINSTORM.md`);
  const contextPath = join(featureRoot, `${milestoneId}-CONTEXT.md`);

  const analysis = analyzeCodebase(basePath);
  const approaches = generateDefaultApproaches(userInput, analysis);
  const brainstormContent = generateBrainstormContent(
    { milestoneId, milestoneTitle, userInput, basePath },
    analysis,
    approaches,
    0,
  );
  const contextContent = extractContextFromBrainstorm(brainstormContent);

  try {
    writeFileSync(brainstormPath, brainstormContent, "utf-8");
    if (contextContent) {
      writeFileSync(contextPath, contextContent, "utf-8");
    }
  } catch (err) {
    throw new Error(`Failed to write brainstorm files: ${err instanceof Error ? err.message : String(err)}`);
  }

  return {
    brainstormPath,
    contextPath,
    confidence: detectLowConfidence(analysis) ? "low" : "high",
    featureId,
  };
}

/**
 * Perform simplified codebase analysis by scanning top-level structure.
 */
function analyzeCodebase(basePath: string): CodebaseAnalysis {
  let projectStructure = "";
  const existingPatterns: string[] = [];
  const priorRelatedTasks: string[] = [];
  const constraintsAndDependencies: string[] = [];

  try {
    const entries = readdirSync(basePath).filter(e => !e.startsWith("."));
    projectStructure = entries.join(", ");

    const pkgPath = join(basePath, "package.json");
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      for (const [name] of Object.entries(deps)) {
        constraintsAndDependencies.push(`${name} (dependency)`);
      }
    }

    const wsysRoot = join(basePath, "docs", "WSYS");
    if (existsSync(wsysRoot)) {
      const wsysEntries = readdirSync(wsysRoot);
      for (const entry of wsysEntries) {
        if (entry.startsWith("WSYS-T")) {
          const templatePath = join(wsysRoot, entry, `${entry.slice(5)}-TEMPLATE.md`);
          if (existsSync(templatePath)) {
            const content = readFileSync(templatePath, "utf-8");
            const titleMatch = content.match(/^#\s+[^:]+:\s*(.+)$/m);
            priorRelatedTasks.push(`${entry}: ${titleMatch ? titleMatch[1] : "untitled"}`);
          }
        }
      }
    }

    if (existsSync(join(basePath, "src", "routes"))) {
      existingPatterns.push("Express.js routes");
    }
    if (existsSync(join(basePath, "src", "services"))) {
      existingPatterns.push("Service layer");
    }
    if (existsSync(join(basePath, "src", "models"))) {
      existingPatterns.push("Model layer");
    }
    if (existsSync(join(basePath, "tsconfig.json"))) {
      existingPatterns.push("TypeScript project");
    }
  } catch {
    // Unable to analyze — return empty
  }

  return {
    projectStructure,
    existingPatterns,
    priorRelatedTasks,
    constraintsAndDependencies,
  };
}

/**
 * Generate default approaches based on user input and analysis.
 */
function generateDefaultApproaches(
  userInput: string,
  analysis: CodebaseAnalysis,
): ProposedApproach[] {
  return [
    {
      name: "Standard implementation",
      description: `Implement ${userInput} using existing patterns: ${analysis.existingPatterns.join(", ") || "standard practices"}`,
      pros: ["Follows existing conventions", "Lower risk", "Easier to maintain"],
      cons: ["May not be optimal", "Could miss better alternatives"],
      effort: "M",
      risk: "low",
    },
    {
      name: "Alternative approach",
      description: `Implement ${userInput} with a different architecture or technology`,
      pros: ["Potentially better solution", "Learning opportunity"],
      cons: ["Higher risk", "May conflict with existing patterns", "More effort"],
      effort: "L",
      risk: "medium",
    },
  ];
}

/**
 * Find existing WSYS feature IDs by scanning docs/ directory.
 * Filters out task directories (WSYS-T*) to only return feature directories.
 */
function findWsysFeatures(basePath: string): string[] {
  const docsDir = join(basePath, "docs");
  if (!existsSync(docsDir)) {
    return [];
  }

  try {
    return readdirSync(docsDir).filter(e => e.startsWith("WSYS-") && !e.startsWith("WSYS-T"));
  } catch {
    return [];
  }
}

/**
 * Derive next sequential milestone ID by scanning docs/ for WSYS-\d+ dirs.
 * Returns "M001" if none exist.
 */
export function deriveNextMilestoneId(basePath: string): string {
  const docsDir = join(basePath, "docs");
  if (!existsSync(docsDir)) return "M001";

  let entries: string[];
  try {
    entries = readdirSync(docsDir);
  } catch {
    return "M001";
  }

  const nums = entries
    .filter(e => /^WSYS-\d+$/.test(e))
    .map(e => parseInt(e.replace("WSYS-", ""), 10))
    .filter(n => !isNaN(n));

  const next = nums.length ? Math.max(...nums) + 1 : 1;
  return `M${String(next).padStart(3, "0")}`;
}

/**
 * Register gsd-brainstorm command tools:
 * - gsd2_brainstorm_start: analyze codebase, return structured context for interactive flow
 * - gsd2_queue_feature: push a confirmed feature to FEATURE-QUEUE.md
 */
export function registerBrainstormCommand(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_brainstorm_start",
    label: "Start Brainstorm Session",
    description: [
      "Begin an interactive brainstorm session for a new feature.",
      "Call this first. It scans the codebase and returns context.",
      "Then: ask clarifying questions one-at-a-time, propose 2-3 approaches,",
      "present design sections for approval, write BRAINSTORM.md + CONTEXT.md,",
      "then call gsd2_confirm_milestone (approved=true) and gsd2_queue_feature.",
    ].join(" "),
    parameters: Type.Object({
      description: Type.String({ description: "Feature description from the user" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const milestoneId = deriveNextMilestoneId(basePath);
      const featureSuffix = milestoneId.replace("M", "");
      const analysis = analyzeCodebase(basePath);

      const lines = [
        `## Brainstorm Session Started`,
        ``,
        `**Feature:** ${params.description}`,
        `**Assigned Milestone ID:** ${milestoneId}`,
        `**Feature Directory:** docs/WSYS-${featureSuffix}/`,
        ``,
        `### Codebase Context`,
        analysis.projectStructure ? `**Structure:** ${analysis.projectStructure}` : "",
        analysis.existingPatterns.length ? `**Patterns:** ${analysis.existingPatterns.join(", ")}` : "",
        analysis.constraintsAndDependencies.length
          ? `**Key deps:** ${analysis.constraintsAndDependencies.slice(0, 5).join(", ")}`
          : "",
        ``,
        `### Instructions`,
        `Follow the superpowers brainstorm flow:`,
        `1. Ask clarifying questions one at a time (purpose, constraints, success criteria)`,
        `2. Propose 2-3 approaches with pros/cons/effort/risk`,
        `3. Present design sections and get approval for each`,
        `4. Call gsd2_brainstorm_milestone with milestoneId="${milestoneId}"`,
        `5. Call gsd2_confirm_milestone with milestoneId="${milestoneId}" approved=true`,
        `6. Call gsd2_queue_feature with featureId="WSYS-${featureSuffix}"`,
      ].filter(Boolean).join("\n");

      return {
        content: [{ type: "text", text: lines }],
        details: { milestoneId, basePath },
      };
    },
  });

  pi.registerTool({
    name: "gsd2_queue_feature",
    label: "Push Feature to Queue",
    description: "Add a confirmed feature to FEATURE-QUEUE.md after brainstorm approval.",
    parameters: Type.Object({
      featureId: Type.String({ description: "Feature ID (e.g. WSYS-001)" }),
      featureName: Type.String({ description: "Human-readable feature name" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const gsdDir = join(basePath, ".gsd");
      addToFeatureQueue(gsdDir, params.featureId, params.featureName);
      return {
        content: [{
          type: "text",
          text: `Feature ${params.featureId} (${params.featureName}) added to queue.`,
        }],
        details: { featureId: params.featureId },
      };
    },
  });
}
