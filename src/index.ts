import { readFileSync } from "node:fs";
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { registerTaskTemplateTool } from "./modules/task-template.js";
import { registerSimilarTaskTool, registerSimilarTaskAutoLoad } from "./modules/similar-task.js";
import { registerWsysTaskTool } from "./modules/wsys-task.js";
import { registerAutoModelSelection } from "./modules/auto-model-selection.js";
import { registerCommitControl } from "./modules/commit-control.js";
import { registerParkMilestone } from "./modules/park-milestone.js";
import { registerDeriveState } from "./modules/derive-state.js";
import { registerDoctorEnhancements } from "./modules/doctor-enhancements.js";
import { registerBrainstormMilestone, registerBrainstormCommand } from "./modules/brainstorm-milestone.js";
import { registerConfirmMilestone } from "./modules/confirm-milestone.js";
import { registerAutoExecutor } from "./modules/auto-executor.js";

// ─── Version Guard ──────────────────────────────────────────────────────────

function checkGsdPiVersion(): void {
  try {
    const pkgPath = require.resolve("@gsd/pi-coding-agent/package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
    const version = pkg.version;
    const [major] = version.split(".").map(Number);
    if (major < 1) {
      throw new Error(
        `@gsd-2/extensions requires @gsd/pi-coding-agent >=1.0.0, found ${version}`
      );
    }
  } catch {
    // gsd-pi not installed — let gsd-pi's own loader handle this
  }
}

// ─── Entry Point ────────────────────────────────────────────────────────────

export default function(pi: ExtensionAPI): void {
  checkGsdPiVersion();

  registerTaskTemplateTool(pi);
  registerSimilarTaskTool(pi);
  registerWsysTaskTool(pi);
  registerAutoModelSelection(pi);
  registerCommitControl(pi);
  registerParkMilestone(pi);
  registerDeriveState(pi);
  registerDoctorEnhancements(pi);
  registerSimilarTaskAutoLoad(pi);
  registerBrainstormMilestone(pi);
  registerConfirmMilestone(pi);
  registerAutoExecutor(pi);
  registerBrainstormCommand(pi);
}
