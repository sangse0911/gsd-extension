import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface ParkEntry {
  parkedAt: number;
  reason: string;
}

const PARK_FILENAME = "parked-milestones.json";

function parkFilePath(basePath: string): string {
  return join(basePath, ".gsd", PARK_FILENAME);
}

function loadParked(basePath: string): Map<string, ParkEntry> {
  const filePath = parkFilePath(basePath);
  if (!existsSync(filePath)) return new Map();
  try {
    const raw = JSON.parse(readFileSync(filePath, "utf-8")) as Record<string, ParkEntry>;
    return new Map(Object.entries(raw));
  } catch {
    return new Map();
  }
}

function saveParked(basePath: string, map: Map<string, ParkEntry>): void {
  const gsdDir = join(basePath, ".gsd");
  if (!existsSync(gsdDir)) mkdirSync(gsdDir, { recursive: true });
  const raw = Object.fromEntries(map.entries());
  writeFileSync(parkFilePath(basePath), JSON.stringify(raw, null, 2), "utf-8");
}

export function registerParkMilestone(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_park_milestone",
    label: "Park Milestone",
    description: "Temporarily park a milestone to work on something else",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID to park" }),
      reason: Type.String({ description: "Reason for parking" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const parked = loadParked(basePath);
      parked.set(params.milestoneId, { parkedAt: Date.now(), reason: params.reason });
      saveParked(basePath, parked);
      return {
        content: [{ type: "text", text: `Milestone ${params.milestoneId} parked. Reason: ${params.reason}` }],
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
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const parked = loadParked(basePath);
      const entry = parked.get(params.milestoneId);
      if (!entry) {
        return {
          content: [{ type: "text", text: `Milestone ${params.milestoneId} is not parked.` }],
          details: undefined,
        };
      }
      parked.delete(params.milestoneId);
      saveParked(basePath, parked);
      return {
        content: [{ type: "text", text: `Milestone ${params.milestoneId} resumed. Was parked for: ${entry.reason}` }],
        details: undefined,
      };
    },
  });

  pi.registerTool({
    name: "gsd2_list_parked_milestones",
    label: "List Parked Milestones",
    description: "Show all currently parked milestones",
    parameters: Type.Object({}),
    async execute(_toolCallId, _params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const parked = loadParked(basePath);
      if (parked.size === 0) {
        return { content: [{ type: "text", text: "No parked milestones." }], details: undefined };
      }
      const lines = ["## Parked Milestones", ""];
      for (const [id, info] of parked.entries()) {
        lines.push(`- **${id}**: ${info.reason} (parked ${new Date(info.parkedAt).toISOString()})`);
      }
      return { content: [{ type: "text", text: lines.join("\n") }], details: undefined };
    },
  });
}
