// packages/gsd-2-extensions/src/modules/commit-control.ts

import type { ExtensionAPI } from "@gsd/pi-coding-agent";

/**
 * Commit control: suppress automatic commits for specific unit types.
 *
 * Reads unit type from unit_start event and cancels before_commit when
 * the unit type matches the suppression list. Unit types that are discussion-
 * or planning-only phases should not trigger code commits.
 */

// Unit types that should not auto-commit (matches skip_commit_for_units in PREFERENCES.md)
const SUPPRESSED_UNIT_TYPES = new Set<string>([
  "discuss-requirements",
  "discuss-project",
  "discuss-milestone",
  "discuss-slice",
  "workflow-preferences",
  "research-milestone",
]);

let currentUnitType: string | undefined;
let currentUnitId: string | undefined;

export function suppressCommitsForUnitType(unitType: string): void {
  SUPPRESSED_UNIT_TYPES.add(unitType);
}

export function isCommitSuppressed(unitType: string | undefined): boolean {
  if (!unitType) return false;
  return SUPPRESSED_UNIT_TYPES.has(unitType);
}

export function registerCommitControl(pi: ExtensionAPI): void {
  pi.on("unit_start", async (event: any) => {
    currentUnitType = event?.unitType ?? undefined;
    currentUnitId = event?.unitId ?? undefined;
  });

  pi.on("unit_end", async () => {
    currentUnitType = undefined;
    currentUnitId = undefined;
  });

  pi.on("before_commit", async () => {
    if (isCommitSuppressed(currentUnitType)) {
      return {
        cancel: true,
        reason: `Commit suppressed for unit type "${currentUnitType}" (${currentUnitId ?? "unknown"})`,
      };
    }
  });
}
