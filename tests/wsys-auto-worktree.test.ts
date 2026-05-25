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
  function initRepo(base: string): void {
    execFileSync("git", ["init"], { cwd: base });
    execFileSync("git", ["config", "user.email", "test@test.com"], { cwd: base });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: base });
    execFileSync("git", ["commit", "--allow-empty", "-m", "init"], { cwd: base });
  }

  function createFeatureCommit(base: string, branchName: string, fileName: string): void {
    execFileSync("git", ["checkout", "-b", branchName], { cwd: base });
    writeFileSync(join(base, fileName), "feature content", "utf-8");
    execFileSync("git", ["add", "."], { cwd: base });
    execFileSync("git", ["commit", "-m", "feature work"], { cwd: base });
  }

  it("squash merges feature branch into explicit target", (t) => {
    const base = join(tmpdir(), `gsd-wsys-wt-3-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => {
      try { execFileSync("git", ["worktree", "prune"], { cwd: base }); } catch {}
      rmSync(base, { recursive: true, force: true });
    });

    initRepo(base);
    createFeatureCommit(base, "WSYS-merge-test", "feature-file.txt");

    // Go back to main and merge
    execFileSync("git", ["checkout", "master"], { cwd: base });
    mergeAutoWorktree(base, "WSYS-merge-test", "merge: feature work", "master");

    // Verify merge commit exists
    const log = execFileSync("git", ["log", "--oneline", "-1"], { cwd: base, encoding: "utf-8" });
    assert.ok(log.includes("merge: feature work"), "should have merge commit");

    removeAutoWorktree(base, "WSYS-merge-test", true);
  });

  it("falls back to main when no preferences override exists", (t) => {
    const base = join(tmpdir(), `gsd-wsys-wt-4-${Date.now()}`);
    const fakeHome = join(tmpdir(), `gsd-home-${Date.now()}`);
    const previousHome = process.env.HOME;

    mkdirSync(base, { recursive: true });
    mkdirSync(fakeHome, { recursive: true });

    process.env.HOME = fakeHome;

    t.after(() => {
      process.env.HOME = previousHome;
      try { execFileSync("git", ["worktree", "prune"], { cwd: base }); } catch {}
      rmSync(base, { recursive: true, force: true });
      rmSync(fakeHome, { recursive: true, force: true });
    });

    initRepo(base);
    execFileSync("git", ["branch", "-m", "main"], { cwd: base });
    createFeatureCommit(base, "WSYS-merge-main", "feature-main.txt");

    execFileSync("git", ["checkout", "main"], { cwd: base });
    mergeAutoWorktree(base, "WSYS-merge-main", "merge: feature work");

    const currentBranch = execFileSync("git", ["branch", "--show-current"], { cwd: base, encoding: "utf-8" }).trim();
    const log = execFileSync("git", ["log", "--oneline", "-1"], { cwd: base, encoding: "utf-8" });
    assert.strictEqual(currentBranch, "main");
    assert.ok(log.includes("merge: feature work"), "should commit onto main by default");
  });

  it("uses main_branch from project preferences when target is omitted", (t) => {
    const base = join(tmpdir(), `gsd-wsys-wt-5-${Date.now()}`);
    const fakeHome = join(tmpdir(), `gsd-home-${Date.now()}-pref`);
    const previousHome = process.env.HOME;

    mkdirSync(base, { recursive: true });
    mkdirSync(fakeHome, { recursive: true });

    process.env.HOME = fakeHome;

    t.after(() => {
      process.env.HOME = previousHome;
      try { execFileSync("git", ["worktree", "prune"], { cwd: base }); } catch {}
      rmSync(base, { recursive: true, force: true });
      rmSync(fakeHome, { recursive: true, force: true });
    });

    initRepo(base);
    createFeatureCommit(base, "WSYS-merge-pref", "feature-pref.txt");

    execFileSync("git", ["checkout", "master"], { cwd: base });
    mkdirSync(join(base, ".gsd"), { recursive: true });
    writeFileSync(join(base, ".gsd", "PREFERENCES.md"), [
      "---",
      "version: 1",
      "git:",
      "  main_branch: master",
      "---",
      "",
    ].join("\n"), "utf-8");
    mergeAutoWorktree(base, "WSYS-merge-pref", "merge: feature work");

    const currentBranch = execFileSync("git", ["branch", "--show-current"], { cwd: base, encoding: "utf-8" }).trim();
    const log = execFileSync("git", ["log", "--oneline", "-1"], { cwd: base, encoding: "utf-8" });
    assert.strictEqual(currentBranch, "master");
    assert.ok(log.includes("merge: feature work"), "should commit onto configured main_branch");
  });
});
