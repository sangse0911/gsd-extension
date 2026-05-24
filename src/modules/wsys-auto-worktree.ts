import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

export interface AutoWorktreeInfo {
  featureId: string;
  worktreePath: string;
  branch: string;
}

/**
 * Create a temporary worktree for auto-processing a WSYS feature.
 */
export function createAutoWorktree(basePath: string, featureId: string): AutoWorktreeInfo {
  const worktreePath = join(basePath, ".gsd", "worktrees", featureId);
  const branch = featureId;

  mkdirSync(join(basePath, ".gsd", "worktrees"), { recursive: true });

  if (existsSync(worktreePath)) {
    try {
      execFileSync("git", ["worktree", "remove", "--force", worktreePath], { cwd: basePath });
    } catch {
      rmSync(worktreePath, { recursive: true, force: true });
    }
  }

  const branchExists = branchExistsAt(basePath, branch);
  if (branchExists) {
    execFileSync("git", ["worktree", "add", worktreePath, branch], { cwd: basePath });
  } else {
    execFileSync("git", ["worktree", "add", "-b", branch, worktreePath], { cwd: basePath });
  }

  return { featureId, worktreePath, branch };
}

function branchExistsAt(basePath: string, branch: string): boolean {
  try {
    execFileSync("git", ["rev-parse", "--verify", branch], { cwd: basePath, encoding: "utf-8" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove the auto worktree and optionally delete the branch.
 */
export function removeAutoWorktree(
  basePath: string,
  featureId: string,
  deleteBranch: boolean = false,
): void {
  const worktreePath = join(basePath, ".gsd", "worktrees", featureId);

  if (existsSync(worktreePath)) {
    execFileSync("git", ["worktree", "remove", "--force", worktreePath], { cwd: basePath });
  }

  if (deleteBranch) {
    try {
      execFileSync("git", ["branch", "-D", featureId], { cwd: basePath });
    } catch {
      // Branch may not exist or already deleted
    }
  }
}

/**
 * Merge a feature branch into target branch via squash merge.
 * Saves and restores the current branch to avoid side effects.
 */
export function mergeAutoWorktree(
  basePath: string,
  featureId: string,
  commitMessage: string,
  targetBranch: string = "main",
): void {
  const currentBranch = execFileSync("git", ["branch", "--show-current"], {
    cwd: basePath,
    encoding: "utf-8",
  }).trim();

  execFileSync("git", ["checkout", targetBranch], { cwd: basePath });

  try {
    execFileSync("git", ["merge", "--squash", featureId], { cwd: basePath });
    execFileSync("git", ["commit", "-m", commitMessage], { cwd: basePath });
  } catch (err) {
    execFileSync("git", ["merge", "--abort"], { cwd: basePath });
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Merge conflict for ${featureId}: ${message}`, { cause: err });
  } finally {
    if (currentBranch) {
      execFileSync("git", ["checkout", currentBranch], { cwd: basePath });
    }
  }
}
