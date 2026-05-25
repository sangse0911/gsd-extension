import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addToFeatureQueue,
  getNextFeatureFromQueue,
  updateFeatureStatus,
  loadFeatureQueue,
  withFileLock,
} from "../src/modules/wsys-feature-queue.js";

describe("Feature Queue", () => {
  it("add feature to queue creates FEATURE-QUEUE.md", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    addToFeatureQueue(gsdDir, "WSYS-aaa", "Login Feature");

    const queuePath = join(gsdDir, "FEATURE-QUEUE.md");
    assert.ok(existsSync(queuePath), "FEATURE-QUEUE.md should exist");

    const content = readFileSync(queuePath, "utf-8");
    assert.ok(content.includes("WSYS-aaa"), "should contain feature ID");
  });

  it("getNextFeatureFromQueue returns first queued feature", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-2-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    addToFeatureQueue(gsdDir, "WSYS-aaa", "Feature A");
    addToFeatureQueue(gsdDir, "WSYS-bbb", "Feature B");

    const next = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(next?.featureId, "WSYS-aaa");
  });

  it("updateFeatureStatus changes status in queue", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-3-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    addToFeatureQueue(gsdDir, "WSYS-aaa", "Feature A");
    updateFeatureStatus(gsdDir, "WSYS-aaa", "running");

    const queue = loadFeatureQueue(gsdDir);
    assert.strictEqual(queue.entries[0].status, "running");
  });

  it("getNextFeatureFromQueue skips non-queued features", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-4-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    addToFeatureQueue(gsdDir, "WSYS-aaa", "Feature A");
    addToFeatureQueue(gsdDir, "WSYS-bbb", "Feature B");
    updateFeatureStatus(gsdDir, "WSYS-aaa", "done");

    const next = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(next?.featureId, "WSYS-bbb");
  });

  it("addToFeatureQueue skips duplicates", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-5-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    addToFeatureQueue(gsdDir, "WSYS-aaa", "Feature A");
    addToFeatureQueue(gsdDir, "WSYS-aaa", "Feature A Updated");

    const queue = loadFeatureQueue(gsdDir);
    assert.strictEqual(queue.entries.length, 1);
    assert.strictEqual(queue.entries[0].featureName, "Feature A");
  });

  it("loadFeatureQueue returns empty for missing file", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-6-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const queue = loadFeatureQueue(gsdDir);
    assert.strictEqual(queue.entries.length, 0);
  });

  it("getNextFeatureFromQueue returns 'running' feature before 'queued'", (t) => {
    const base = join(tmpdir(), `gsd-wsys-queue-prio-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    addToFeatureQueue(gsdDir, "WSYS-001", "Feature A");
    addToFeatureQueue(gsdDir, "WSYS-002", "Feature B");
    updateFeatureStatus(gsdDir, "WSYS-002", "running");

    const next = getNextFeatureFromQueue(gsdDir);
    assert.strictEqual(next?.featureId, "WSYS-002", "running feature takes priority");
  });

  it("withFileLock executes fn and returns result", (t) => {
    const base = join(tmpdir(), `gsd-wsys-lock-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const lockPath = join(gsdDir, "FEATURE-QUEUE.md.lock");

    let called = false;
    const result = withFileLock(lockPath, () => {
      called = true;
      return "ok";
    });
    assert.strictEqual(result, "ok");
    assert.ok(called);
  });
});
