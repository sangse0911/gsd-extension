import type { ConfirmResult } from "../shared/brainstorm-types.js";
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// In-memory state for confirm decisions
// Keyed by milestoneId
const confirmState = new Map<string, { rejectCount: number; approved: boolean }>();

/**
 * Reset confirm state (for testing).
 */
export function resetConfirmState(): void {
  confirmState.clear();
}

/**
 * Record a confirm decision for a brainstorm session.
 *
 * @param milestoneId - The milestone being confirmed
 * @param approved - Whether the user approved the brainstorm
 * @returns ConfirmResult with decision metadata
 */
export function confirmBrainstorm(milestoneId: string, approved: boolean): ConfirmResult {
  const state = confirmState.get(milestoneId) || { rejectCount: 0, approved: false };

  if (approved) {
    state.approved = true;
    state.rejectCount = 0;
  } else {
    state.rejectCount += 1;
  }

  if (!confirmState.has(milestoneId)) {
    confirmState.set(milestoneId, state);
  }

  return {
    approved: state.approved,
    rejectCount: state.rejectCount,
    needsDiscussion: !approved || state.rejectCount >= 3,
  };
}

/**
 * Get the current reject count for a milestone.
 *
 * @param milestoneId - The milestone to check
 * @returns Number of times brainstorm was rejected
 */
export function getRejectCount(milestoneId: string): number {
  return confirmState.get(milestoneId)?.rejectCount || 0;
}

/**
 * Check if a milestone should fallback to discuss-milestone.
 *
 * Returns true when reject count >= 3.
 */
export function needsFallbackToDiscuss(milestoneId: string): boolean {
  return getRejectCount(milestoneId) >= 3;
}

// ─── Registration ───────────────────────────────────────────────────────────

/**
 * Register confirm-milestone tool.
 */
export function registerConfirmMilestone(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_confirm_milestone",
    label: "Confirm Milestone Brainstorm",
    description: "Get user approval for brainstorm result. YES proceeds to plan, NO opens discussion.",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID (e.g. M001)" }),
      approved: Type.Boolean({ description: "Whether the brainstorm is approved (true=YES, false=NO)" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const result = confirmBrainstorm(params.milestoneId, params.approved);
      const basePath = ctx.cwd;
      const milestoneDir = join(basePath, ".gsd", "milestones", params.milestoneId);

      // Ensure directory exists (shared between both branches)
      try {
        if (!existsSync(milestoneDir)) {
          mkdirSync(milestoneDir, { recursive: true });
        }
      } catch (err) {
        return {
          content: [{ type: "text", text: `Failed to create milestone directory: ${err instanceof Error ? err.message : String(err)}` }],
          details: { error: true },
        };
      }

      if (result.approved) {
        const confirmedPath = join(milestoneDir, `${params.milestoneId}-CONFIRMED`);
        try {
          writeFileSync(confirmedPath, "approved", "utf-8");
        } catch (err) {
          return {
            content: [{ type: "text", text: `Failed to write CONFIRMED flag: ${err instanceof Error ? err.message : String(err)}` }],
            details: { approved: true, error: true },
          };
        }

        return {
          content: [
            {
              type: "text",
              text: `Milestone ${params.milestoneId} brainstorm approved. CONTEXT.md confirmed. Proceeding to plan-milestone.`,
            },
          ],
          details: { approved: true },
        };
      } else {
        const needsDiscussPath = join(milestoneDir, `${params.milestoneId}-NEEDS-DISCUSSION`);
        try {
          writeFileSync(needsDiscussPath, `rejected ${result.rejectCount} times`, "utf-8");
        } catch (err) {
          return {
            content: [{ type: "text", text: `Failed to write NEEDS-DISCUSSION flag: ${err instanceof Error ? err.message : String(err)}` }],
            details: { approved: false, error: true },
          };
        }

        const message = result.rejectCount >= 3
          ? `Milestone ${params.milestoneId} brainstorm rejected ${result.rejectCount} times. Falling back to discuss-milestone.`
          : `Milestone ${params.milestoneId} brainstorm not approved (rejection ${result.rejectCount}/3). Refine or discuss further.`;

        return {
          content: [{ type: "text", text: message }],
          details: { approved: false, rejectCount: result.rejectCount },
        };
      }
    },
  });
}
