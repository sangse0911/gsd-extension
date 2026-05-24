import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { initWsysFeature } from "../src/modules/wsys-feature-init.js";
import { resolveWsysFeatureRoot, resolveWsysMilestonePath, resolveWsysTaskPath } from "../src/modules/wsys-feature-paths.js";
import { addToFeatureQueue, getNextFeatureFromQueue, updateFeatureStatus, loadFeatureQueue } from "../src/modules/wsys-feature-queue.js";

describe("WSYS Feature Integration", () => {
  it("full workflow: init -> queue -> resolve paths", (t) => {
    const base = join(tmpdir(), `gsd-wsys-integration-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    // Initialize git repo
    execFileSync("git", ["init"], { cwd: base });
    execFileSync("git", ["config", "user.email", "test@test.com"], { cwd: base });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: base });
    execFileSync("git", ["commit", "--allow-empty", "-m", "init"], { cwd: base });

    // Init feature
    const initResult = initWsysFeature(base, "WSYS-aaa", "Login Feature");
    assert.ok(existsSync(initResult.featureRoot));
    assert.strictEqual(initResult.created, true);
    assert.ok(existsSync(join(initResult.featureRoot, "FEATURE.md")), "FEATURE.md should exist");

    // Add to queue
    const gsdDir = join(base, ".gsd");
    addToFeatureQueue(gsdDir, "WSYS-aaa", "Login Feature");

    const next = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(next?.featureId, "WSYS-aaa");
    assert.strictEqual(next?.status, "queued");

    // Resolve paths
    const featureRoot = resolveWsysFeatureRoot(base, "WSYS-aaa");
    const milestonePath = resolveWsysMilestonePath(featureRoot, "M001");
    const taskPath = resolveWsysTaskPath(featureRoot, "M001", "S01", "T01");

    assert.strictEqual(featureRoot, join(base, "docs", "WSYS-aaa"));
    assert.strictEqual(milestonePath, join(featureRoot, "M001"));
    assert.strictEqual(taskPath, join(featureRoot, "M001", "slices", "S01", "tasks", "T01"));

    // Update status
    updateFeatureStatus(gsdDir, "WSYS-aaa", "running");
    const queue = loadFeatureQueue(gsdDir);
    assert.strictEqual(queue.entries[0].status, "running");
  });

  it("multiple features in queue are processed in order", (t) => {
    const base = join(tmpdir(), `gsd-wsys-integration-2-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    execFileSync("git", ["init"], { cwd: base });
    execFileSync("git", ["config", "user.email", "test@test.com"], { cwd: base });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: base });
    execFileSync("git", ["commit", "--allow-empty", "-m", "init"], { cwd: base });

    // Init multiple features
    initWsysFeature(base, "WSYS-aaa", "Feature A");
    initWsysFeature(base, "WSYS-bbb", "Feature B");

    // Add to queue
    const gsdDir = join(base, ".gsd");
    addToFeatureQueue(gsdDir, "WSYS-aaa", "Feature A");
    addToFeatureQueue(gsdDir, "WSYS-bbb", "Feature B");

    // Process in order
    const first = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(first?.featureId, "WSYS-aaa");

    updateFeatureStatus(gsdDir, "WSYS-aaa", "done");

    const second = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(second?.featureId, "WSYS-bbb");

    updateFeatureStatus(gsdDir, "WSYS-bbb", "done");

    const third = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(third, null, "should return null when all features are done");
  });
});
