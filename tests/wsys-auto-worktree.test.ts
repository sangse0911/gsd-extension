import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createAutoWorktree, removeAutoWorktree, mergeAutoWorktree } from "../src/modules/wsys-auto-worktree.js";

describe("createAutoWorktree", () => {
  it("throws if git repo doesn't exist", (t) => {
    const base = join(tmpdir(), `gsd-wsys-wt-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    assert.throws(() => createAutoWorktree(base, "WSYS-aaa"), /not a git repository/i);
  });

  it("creates worktree in valid git repo", (t) => {
    const base = join(tmpdir(), `gsd-wsys-wt-2-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => {
      try { execFileSync("git", ["worktree", "prune"], { cwd: base }); } catch {}
      rmSync(base, { recursive: true, force: true });
    });

    execFileSync("git", ["init"], { cwd: base });
    execFileSync("git", ["config", "user.email", "test@test.com"], { cwd: base });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: base });
    execFileSync("git", ["commit", "--allow-empty", "-m", "init"], { cwd: base });

    const result = createAutoWorktree(base, "WSYS-aaa");
    assert.ok(existsSync(result.worktreePath), "worktree path should exist");
    assert.strictEqual(result.featureId, "WSYS-aaa");
    assert.strictEqual(result.branch, "WSYS-aaa");

    removeAutoWorktree(base, "WSYS-aaa", true);
  });
});

describe("mergeAutoWorktree", () => {
  it("squash merges feature branch into target", (t) => {
    const base = join(tmpdir(), `gsd-wsys-wt-3-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => {
      try { execFileSync("git", ["worktree", "prune"], { cwd: base }); } catch {}
      rmSync(base, { recursive: true, force: true });
    });

    execFileSync("git", ["init"], { cwd: base });
    execFileSync("git", ["config", "user.email", "test@test.com"], { cwd: base });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: base });
    execFileSync("git", ["commit", "--allow-empty", "-m", "init"], { cwd: base });

    // Create feature branch with a commit
    execFileSync("git", ["checkout", "-b", "WSYS-merge-test"], { cwd: base });
    writeFileSync(join(base, "feature-file.txt"), "feature content", "utf-8");
    execFileSync("git", ["add", "."], { cwd: base });
    execFileSync("git", ["commit", "-m", "feature work"], { cwd: base });

    // Go back to main and merge
    execFileSync("git", ["checkout", "master"], { cwd: base });
    mergeAutoWorktree(base, "WSYS-merge-test", "merge: feature work", "master");

    // Verify merge commit exists
    const log = execFileSync("git", ["log", "--oneline", "-1"], { cwd: base, encoding: "utf-8" });
    assert.ok(log.includes("merge: feature work"), "should have merge commit");

    removeAutoWorktree(base, "WSYS-merge-test", true);
  });
});
