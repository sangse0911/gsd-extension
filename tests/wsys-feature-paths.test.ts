import { describe, it } from "node:test";
import assert from "node:assert";
import { join } from "node:path";
import {
  resolveWsysFeatureRoot,
  resolveFeatureId,
  resolveWsysMilestonePath,
  resolveWsysSlicePath,
  resolveWsysTaskPath,
} from "../src/modules/wsys-feature-paths.js";

describe("resolveWsysFeatureRoot", () => {
  it("returns docs/WSYS-{featureId} path", () => {
    const featureRoot = resolveWsysFeatureRoot("/project", "WSYS-aaa");
    assert.strictEqual(featureRoot, join("/project", "docs", "WSYS-aaa"));
  });
});

describe("resolveFeatureId", () => {
  it("extracts feature ID from branch name WSYS-aaa", () => {
    assert.strictEqual(resolveFeatureId("WSYS-aaa"), "WSYS-aaa");
    assert.strictEqual(resolveFeatureId("feature/WSYS-bbb"), "WSYS-bbb");
  });

  it("returns null for non-WSYS branch", () => {
    assert.strictEqual(resolveFeatureId("main"), null);
    assert.strictEqual(resolveFeatureId("feature-login"), null);
  });

  it("handles edge cases: hyphens in ID, nested branch prefix", () => {
    assert.strictEqual(resolveFeatureId("WSYS-login-feature"), "WSYS-login-feature");
    assert.strictEqual(resolveFeatureId("feat/WSYS-auth"), "WSYS-auth");
  });

  it("returns null for WSYS- with empty ID", () => {
    assert.strictEqual(resolveFeatureId("WSYS-"), null);
  });
});

describe("resolveWsysMilestonePath", () => {
  it("returns milestone path within feature root", () => {
    const featureRoot = "/project/docs/WSYS-aaa";
    const milestonePath = resolveWsysMilestonePath(featureRoot, "M001");
    assert.strictEqual(milestonePath, join(featureRoot, "M001"));
  });
});

describe("resolveWsysSlicePath", () => {
  it("returns slice path within milestone", () => {
    const featureRoot = "/project/docs/WSYS-aaa";
    const slicePath = resolveWsysSlicePath(featureRoot, "M001", "S01");
    assert.strictEqual(slicePath, join(featureRoot, "M001", "slices", "S01"));
  });
});

describe("resolveWsysTaskPath", () => {
  it("returns task path within slice", () => {
    const featureRoot = "/project/docs/WSYS-aaa";
    const taskPath = resolveWsysTaskPath(featureRoot, "M001", "S01", "T01");
    assert.strictEqual(taskPath, join(featureRoot, "M001", "slices", "S01", "tasks", "T01"));
  });
});
