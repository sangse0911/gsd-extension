// packages/gsd-2-extensions/src/modules/doctor-enhancements.ts

import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";

export function registerDoctorEnhancements(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_doctor_check",
    label: "GSD-2 Doctor Check",
    description: "Run enhanced diagnostic checks on the project",
    parameters: Type.Object({
      level: Type.Optional(Type.Enum({
        quick: "quick",
        full: "full",
        deep: "deep",
      }, { description: "Check depth level" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const level = params.level || "quick";
      const results = await runDoctorChecks(ctx.cwd, level);

      const lines = [`## Doctor Check (${level})`, ""];
      if (results.length === 0) {
        lines.push("All checks passed.");
      } else {
        for (const r of results) {
          lines.push(`- [${r.severity}] ${r.message}`);
        }
      }

      return { content: [{ type: "text", text: lines.join("\n") }], details: undefined };
    },
  });
}

interface DoctorResult {
  severity: "info" | "warning" | "error";
  message: string;
}

async function runDoctorChecks(cwd: string, level: string): Promise<DoctorResult[]> {
  const results: DoctorResult[] = [];

  try {
    const { execSync } = await import("node:child_process");
    execSync("git status", { cwd, stdio: "pipe" });
  } catch {
    results.push({ severity: "error", message: "Not a git repository" });
  }

  const { existsSync } = await import("node:fs");
  if (!existsSync(`${cwd}/.gsd`)) {
    results.push({ severity: "warning", message: ".gsd directory not found" });
  }

  return results;
}
