// packages/gsd-2-extensions/src/shared/paths.ts

import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { WsysPrefs } from "./types.js";

/** Default WSYS directory name */
const DEFAULT_WSYS_ROOT = "WSYS";

/**
 * Resolve the WSYS task root directory for a given project.
 *
 * If prefs.microservices_doc_root is set, uses that. Otherwise
 * resolves to `<basePath>/docs/WSYS` or `<basePath>/WSYS`.
 */
export function resolveWsysTaskRoot(
  basePath: string,
  prefs?: WsysPrefs,
): string {
  if (prefs?.microservices_doc_root) {
    return resolve(basePath, prefs.microservices_doc_root);
  }

  // Try docs/WSYS first, fall back to WSYS at root
  const docsWsys = resolve(basePath, "docs", DEFAULT_WSYS_ROOT);
  if (existsSync(docsWsys)) {
    return docsWsys;
  }

  return resolve(basePath, DEFAULT_WSYS_ROOT);
}

/**
 * Resolve the full path to a WSYS task directory.
 *
 * Returns `<root>/WSYS-<taskId>/` (e.g. `/project/docs/WSYS/WSYS-T01/`).
 */
export function resolveWsysTaskPath(
  basePath: string,
  taskId: string,
  prefs?: WsysPrefs,
): string {
  const root = resolveWsysTaskRoot(basePath, prefs);
  return join(root, `WSYS-${taskId}`);
}

/**
 * Ensure a WSYS task directory exists, creating it if necessary.
 *
 * Returns the directory path. Does not create parent dirs if they
 * don't exist (will throw).
 */
export function ensureWsysTaskDir(
  basePath: string,
  taskId: string,
  prefs?: WsysPrefs,
): string {
  const dirPath = resolveWsysTaskPath(basePath, taskId, prefs);
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }
  return dirPath;
}
