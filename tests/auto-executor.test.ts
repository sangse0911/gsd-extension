import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  resolveCheckpointDir,
  resolveNextTask,
  markTaskDone,
  isAutoMode,
  loadFeatureContext,
  registerAutoExecutor,
} from "../src/modules/auto-executor.js";

function makeBase(): { base: string; cleanup: () => void } {
  const base = join(tmpdir(), `auto-exec-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(base, { recursive: true });
  return { base, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

describe("resolveCheckpointDir", () => {
  it("returns .gsd/worktrees/featureId/tasks path", () => {
    const result = resolveCheckpointDir("/project", "WSYS-001");
    assert.strictEqual(result, "/project/.gsd/worktrees/WSYS-001/tasks");
  });
});

describe("markTaskDone + resolveNextTask", () => {
  it("markTaskDone writes a .done flag file", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    markTaskDone(base, "WSYS-001", "T01");

    const flagPath = join(base, ".gsd", "worktrees", "WSYS-001", "tasks", "T01.done");
    assert.ok(existsSync(flagPath), "T01.done should exist");
  });

  it("resolveNextTask returns null when task list is empty", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    const next = resolveNextTask(base, "WSYS-001", []);
    assert.strictEqual(next, null);
  });

  it("resolveNextTask returns first task without .done flag", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    markTaskDone(base, "WSYS-001", "T01");
    markTaskDone(base, "WSYS-001", "T02");

    const next = resolveNextTask(base, "WSYS-001", ["T01", "T02", "T03"]);
    assert.strictEqual(next, "T03");
  });

  it("resolveNextTask returns null when all tasks done", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    markTaskDone(base, "WSYS-001", "T01");
    markTaskDone(base, "WSYS-001", "T02");

    const next = resolveNextTask(base, "WSYS-001", ["T01", "T02"]);
    assert.strictEqual(next, null);
  });

  it("resolveNextTask returns T01 when no tasks are done yet", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    const next = resolveNextTask(base, "WSYS-001", ["T01", "T02", "T03"]);
    assert.strictEqual(next, "T01");
  });
});

describe("isAutoMode", () => {
  it("returns true when GSD_AUTO=1", () => {
    process.env.GSD_AUTO = "1";
    assert.strictEqual(isAutoMode(), true);
    delete process.env.GSD_AUTO;
  });

  it("returns false when GSD_AUTO not set", () => {
    delete process.env.GSD_AUTO;
    assert.strictEqual(isAutoMode(), false);
  });
});

describe("loadFeatureContext", () => {
  it("returns empty string when CONTEXT.md does not exist", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    const result = loadFeatureContext(base, "WSYS-001");
    assert.strictEqual(result, "");
  });

  it("returns CONTEXT.md content when file exists", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    const featureDir = join(base, "docs", "WSYS-001");
    mkdirSync(featureDir, { recursive: true });
    writeFileSync(join(featureDir, "M001-CONTEXT.md"), "# Context\nDo the thing.", "utf-8");

    const result = loadFeatureContext(base, "WSYS-001");
    assert.ok(result.includes("Do the thing."));
  });
});

describe("registerAutoExecutor", () => {
  it("registers gsd2_mark_task_done and gsd2_get_resume_point tools", () => {
    const tools: string[] = [];
    const events: string[] = [];
    const mockPi = {
      registerTool: (def: { name: string }) => tools.push(def.name),
      on: (event: string) => events.push(event),
    };
    registerAutoExecutor(mockPi as any);
    assert.ok(tools.includes("gsd2_mark_task_done"));
    assert.ok(tools.includes("gsd2_get_resume_point"));
    assert.ok(events.includes("session_start"));
  });
});
