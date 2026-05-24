import { join } from "node:path";

/**
 * Resolve the WSYS feature root directory.
 * @param basePath - Project root path
 * @param featureId - Feature ID (e.g. "WSYS-aaa")
 * @returns Full path to docs/WSYS-{featureId}/
 */
export function resolveWsysFeatureRoot(basePath: string, featureId: string): string {
  return join(basePath, "docs", featureId);
}

/**
 * Extract feature ID from git branch name.
 * Matches branches starting with "WSYS-" or containing "/WSYS-".
 * @param branchName - Git branch name
 * @returns Feature ID or null if not a WSYS branch
 */
export function resolveFeatureId(branchName: string): string | null {
  const match = branchName.match(/(?:^|\/)(WSYS-[^/]+)$/);
  return match ? match[1] : null;
}

/**
 * Resolve milestone path within feature root.
 * @param featureRoot - WSYS feature root path
 * @param milestoneId - Milestone ID (e.g. "M001")
 * @returns Full path to {featureRoot}/{milestoneId}/
 */
export function resolveWsysMilestonePath(featureRoot: string, milestoneId: string): string {
  return join(featureRoot, milestoneId);
}

/**
 * Resolve slice path within milestone.
 * @param featureRoot - WSYS feature root path
 * @param milestoneId - Milestone ID
 * @param sliceId - Slice ID (e.g. "S01")
 * @returns Full path to {featureRoot}/{milestoneId}/slices/{sliceId}/
 */
export function resolveWsysSlicePath(
  featureRoot: string,
  milestoneId: string,
  sliceId: string,
): string {
  return join(featureRoot, milestoneId, "slices", sliceId);
}

/**
 * Resolve task path within slice.
 * @param featureRoot - WSYS feature root path
 * @param milestoneId - Milestone ID
 * @param sliceId - Slice ID
 * @param taskId - Task ID (e.g. "T01")
 * @returns Full path to {featureRoot}/{milestoneId}/slices/{sliceId}/tasks/{taskId}/
 */
export function resolveWsysTaskPath(
  featureRoot: string,
  milestoneId: string,
  sliceId: string,
  taskId: string,
): string {
  return join(featureRoot, milestoneId, "slices", sliceId, "tasks", taskId);
}
