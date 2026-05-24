// packages/gsd-2-extensions/src/modules/park-milestone.ts

import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";

const PARKED_MILESTONES = new Map<string, { parkedAt: number; reason: string }>();

export function registerParkMilestone(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_park_milestone",
    label: "Park Milestone",
    description: "Temporarily park a milestone to work on something else",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID to park" }),
      reason: Type.String({ description: "Reason for parking" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, _ctx) {
      PARKED_MILESTONES.set(params.milestoneId, {
        parkedAt: Date.now(),
        reason: params.reason,
      });

      return {
        content: [
          {
            type: "text",
            text: `Milestone ${params.milestoneId} parked. Reason: ${params.reason}`,
          },
        ],
        details: undefined,
      };
    },
  });

  pi.registerTool({
    name: "gsd2_unpark_milestone",
    label: "Unpark Milestone",
    description: "Resume a parked milestone",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID to unpark" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, _ctx) {
      const parked = PARKED_MILESTONES.get(params.milestoneId);
      if (!parked) {
        return {
          content: [
            { type: "text", text: `Milestone ${params.milestoneId} is not parked.` },
          ],
          details: undefined,
        };
      }

      PARKED_MILESTONES.delete(params.milestoneId);
      return {
        content: [
          {
            type: "text",
            text: `Milestone ${params.milestoneId} resumed. Was parked for: ${parked.reason}`,
          },
        ],
        details: undefined,
      };
    },
  });

  pi.registerTool({
    name: "gsd2_list_parked_milestones",
    label: "List Parked Milestones",
    description: "Show all currently parked milestones",
    parameters: Type.Object({}),
    async execute(_toolCallId, _params, _signal, _onUpdate, _ctx) {
      if (PARKED_MILESTONES.size === 0) {
        return { content: [{ type: "text", text: "No parked milestones." }], details: undefined };
      }

      const lines = ["## Parked Milestones", ""];
      for (const [id, info] of PARKED_MILESTONES.entries()) {
        lines.push(`- **${id}**: ${info.reason} (parked ${new Date(info.parkedAt).toISOString()})`);
      }

      return { content: [{ type: "text", text: lines.join("\n") }], details: undefined };
    },
  });
}
