import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

export interface AutoWorktreeInfo {
  featureId: string;
  worktreePath: string;
  branch: string;
}

function extractFrontmatter(content: string): string | null {
  const startMarker = content.startsWith("---\r\n") ? "---\r\n" : "---\n";
  if (!content.startsWith(startMarker)) return null;

  const searchStart = startMarker.length;
  const endIdx = content.indexOf("\n---", searchStart);
  if (endIdx === -1) return null;

  return content.slice(searchStart, endIdx).replace(/\r/g, "");
}

function stripInlineComment(value: string): string {
  let result = "";
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];

    if (char === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      result += char;
      continue;
    }

    if (char === "\"" && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      result += char;
      continue;
    }

    if (char === "#" && !inSingleQuote && !inDoubleQuote) {
      break;
    }

    result += char;
  }

  return result.trim();
}

function parseGitMainBranch(frontmatter: string): string | null {
  const lines = frontmatter.split("\n");
  let gitIndent: number | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const indent = rawLine.length - rawLine.trimStart().length;

    if (gitIndent === null) {
      if (/^git:\s*$/.test(trimmed)) {
        gitIndent = indent;
      }
      continue;
    }

    if (indent <= gitIndent) {
      gitIndent = null;
      if (/^git:\s*$/.test(trimmed)) {
        gitIndent = indent;
      }
      continue;
    }

    const match = rawLine.match(/^\s*main_branch:\s*(.+?)\s*$/);
    if (!match) continue;

    const candidate = stripInlineComment(match[1]).replace(/^['"]|['"]$/g, "").trim();
    return candidate || null;
  }

  return null;
}

function readConfiguredMainBranchFromFile(path: string): string | null {
  if (!existsSync(path)) return null;

  try {
    const frontmatter = extractFrontmatter(readFileSync(path, "utf-8"));
    if (!frontmatter) return null;
    return parseGitMainBranch(frontmatter);
  } catch {
    return null;
  }
}

function resolveConfiguredMainBranch(basePath: string): string | null {
  const projectPreferencePath = join(basePath, ".gsd", "PREFERENCES.md");
  const globalPreferencePath = join(homedir(), ".gsd", "PREFERENCES.md");

  return readConfiguredMainBranchFromFile(projectPreferencePath)
    ?? readConfiguredMainBranchFromFile(globalPreferencePath);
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
 * When targetBranch is omitted, prefer git.main_branch from PREFERENCES.md,
 * then fall back to "main". Saves and restores the current branch.
 */
export function mergeAutoWorktree(
  basePath: string,
  featureId: string,
  commitMessage: string,
  targetBranch?: string,
): void {
  const resolvedTargetBranch = targetBranch ?? resolveConfiguredMainBranch(basePath) ?? "main";
  const currentBranch = execFileSync("git", ["branch", "--show-current"], {
    cwd: basePath,
    encoding: "utf-8",
  }).trim();

  execFileSync("git", ["checkout", resolvedTargetBranch], { cwd: basePath });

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
