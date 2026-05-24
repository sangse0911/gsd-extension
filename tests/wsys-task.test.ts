import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, rmSync, readFileSync, mkdirSync } from "node:fs";
import { createWsysTaskDirectory } from "../src/modules/wsys-task.js";

function makeTestDir() {
  const dir = `/tmp/gsd2-wsys-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  mkdirSync(dir, { recursive: true });
  return dir;
}

describe("createWsysTaskDirectory", () => {
  it("creates WSYS directory with template file", () => {
    const testDir = makeTestDir();
    try {
      const result = createWsysTaskDirectory(testDir, "T01", {
        title: "Test Task",
        description: "A test task",
        milestoneId: "M001",
        sliceId: "S01",
      });

      assert.ok(result.created);
      assert.ok(existsSync(result.dirPath));
      assert.ok(existsSync(result.templatePath));

      const content = readFileSync(result.templatePath, "utf-8");
      assert.ok(content.includes("# T01: Test Task"));
      assert.ok(content.includes("**Milestone:** M001"));
    } finally {
      if (existsSync(testDir)) rmSync(testDir, { recursive: true });
    }
  });

  it("does not overwrite existing template (idempotent)", () => {
    const testDir = makeTestDir();
    try {
      const result1 = createWsysTaskDirectory(testDir, "T02", {
        title: "Original",
        description: "Original description",
        milestoneId: "M001",
        sliceId: "S01",
      });

      const result2 = createWsysTaskDirectory(testDir, "T02", {
        title: "Replacement",
        description: "Replacement description",
        milestoneId: "M001",
        sliceId: "S01",
      });

      assert.ok(!result2.created);
      const content = readFileSync(result1.templatePath, "utf-8");
      assert.ok(content.includes("Original"));
      assert.ok(!content.includes("Replacement"));
    } finally {
      if (existsSync(testDir)) rmSync(testDir, { recursive: true });
    }
  });

  it("includes services when provided", () => {
    const testDir = makeTestDir();
    try {
      const result = createWsysTaskDirectory(testDir, "T03", {
        title: "Service Task",
        description: "Update services",
        milestoneId: "M001",
        sliceId: "S01",
        services: ["auth-service", "api-gateway"],
      });

      const content = readFileSync(result.templatePath, "utf-8");
      assert.ok(content.includes("## Affected Services"));
      assert.ok(content.includes("- auth-service"));
      assert.ok(content.includes("- api-gateway"));
    } finally {
      if (existsSync(testDir)) rmSync(testDir, { recursive: true });
    }
  });
});
