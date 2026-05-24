// packages/gsd-2-extensions/src/modules/commit-control.ts

import type { ExtensionAPI } from "@gsd/pi-coding-agent";

/**
 * Commit control: allows suppressing automatic commits for specific units.
 *
 * Tracks the active unit via unit_start/unit_end events and cancels commits
 * when the current unit is in the suppression set.
 */
const SUPPRESSED_UNITS = new Set<string>();
let currentUnitId: string | undefined;

export function suppressCommitsForUnit(unitId: string): void {
  SUPPRESSED_UNITS.add(unitId);
}

export function isCommitSuppressed(unitId: string): boolean {
  return SUPPRESSED_UNITS.has(unitId);
}

export function registerCommitControl(pi: ExtensionAPI): void {
  pi.on("unit_start", async (event) => {
    if (event?.unitId) {
      currentUnitId = event.unitId;
    }
  });

  pi.on("unit_end", async () => {
    currentUnitId = undefined;
  });

  pi.on("before_commit", async () => {
    if (currentUnitId && isCommitSuppressed(currentUnitId)) {
      return { cancel: true, reason: `Commit suppressed for unit ${currentUnitId}` };
    }
  });
}
