import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolveWsysFeatureRoot } from "./wsys-feature-paths.js";
import type { WsysFeatureInitResult } from "../shared/types.js";

/**
 * Initialize a WSYS feature root directory with required files.
 * Idempotent: if feature root already exists, does not overwrite.
 *
 * @param basePath - Project root path
 * @param featureId - Feature ID (e.g. "WSYS-aaa")
 * @param featureName - Human-readable feature name
 * @returns WsysFeatureInitResult with paths and creation status
 */
export function initWsysFeature(
  basePath: string,
  featureId: string,
  featureName: string,
): WsysFeatureInitResult {
  const featureRoot = resolveWsysFeatureRoot(basePath, featureId);
  const featureMdPath = join(featureRoot, "FEATURE.md");

  if (existsSync(featureMdPath)) {
    return { featureRoot, featureId, created: false };
  }

  mkdirSync(featureRoot, { recursive: true });

  const timestamp = new Date().toISOString();

  writeFileSync(
    join(featureRoot, "FEATURE.md"),
    `# Feature: ${featureName}\n\n**Feature ID:** ${featureId}\n**Created:** ${timestamp}\n**Status:** queued\n`,
    "utf-8",
  );

  writeFileSync(
    join(featureRoot, "PROJECT.md"),
    `# Project Context\n\n<!-- Add project context here -->\n`,
    "utf-8",
  );

  writeFileSync(
    join(featureRoot, "DECISIONS.md"),
    `# Decisions\n\n<!-- Record decisions here -->\n`,
    "utf-8",
  );

  writeFileSync(
    join(featureRoot, "STATE.md"),
    `# State\n\n<!-- Runtime state -->\n`,
    "utf-8",
  );

  writeFileSync(
    join(featureRoot, "QUEUE.md"),
    `# Task Queue\n\n<!-- Tasks will be added here -->\n`,
    "utf-8",
  );

  return { featureRoot, featureId, created: true };
}
