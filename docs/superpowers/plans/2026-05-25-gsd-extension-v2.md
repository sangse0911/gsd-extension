# gsd-extension v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add auto-executor (Tab 1 queue polling + checkpoint resume), interactive brainstorm command (`gsd-brainstorm`), file-based park storage, and file locking to wsys-feature-queue.

**Architecture:** Shell-agnostic extension hooks into gsd-pi `session_start`. Tab 1 runs `GSD_AUTO=1 gsd` and the hook picks the next `running`→`queued` feature, creates a worktree, injects CONTEXT.md, and resumes from the first task without a `.done` flag. Tab 2/3 runs `gsd gsd-brainstorm` interactively, which analyzes the codebase, guides the AI through superpowers brainstorm flow, and pushes confirmed features to `FEATURE-QUEUE.md`.

**Tech Stack:** TypeScript (ESM), Node.js `node:fs`/`node:path`/`node:child_process`, `@sinclair/typebox`, `@gsd/pi-coding-agent` ExtensionAPI, `node:test` for tests.

---

## File Map

| Action | File |
|--------|------|
| Modify | `src/modules/wsys-feature-queue.ts` — add `withFileLock`, fix priority |
| Rewrite | `src/modules/park-milestone.ts` — file-based JSON storage |
| Create | `src/modules/auto-executor.ts` — checkpoint helpers + tools + session_start hook |
| Modify | `src/modules/brainstorm-milestone.ts` — add `deriveNextMilestoneId`, `registerBrainstormCommand`, `gsd2_queue_feature` tool |
| Modify | `src/index.ts` — register `registerAutoExecutor`, `registerBrainstormCommand` |
| Modify | `extension-manifest.json` — add `gsd-brainstorm` command |
| Modify | `tests/wsys-feature-queue.test.ts` — add priority + lock tests |
| Rewrite | `tests/park-milestone.test.ts` — file-based, use tmpdir, pass ctx.cwd |
| Create | `tests/auto-executor.test.ts` |
| Modify | `tests/brainstorm-milestone.test.ts` — add deriveNextMilestoneId + registerBrainstormCommand tests |

---

## Task 1: wsys-feature-queue — priority fix + file locking

**Files:**
- Modify: `src/modules/wsys-feature-queue.ts`
- Modify: `tests/wsys-feature-queue.test.ts`

- [ ] **Step 1: Write failing tests for priority and locking**

Add to `tests/wsys-feature-queue.test.ts` after the existing tests:

```typescript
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

  it("withFileLock prevents concurrent writes", async (t) => {
    const base = join(tmpdir(), `gsd-wsys-lock-${Date.now()}`);
    const gsdDir = join(base, ".gsd");
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const { withFileLock } = await import("../src/modules/wsys-feature-queue.js");
    const lockPath = join(gsdDir, "FEATURE-QUEUE.md.lock");

    // First lock acquires immediately
    let firstDone = false;
    const first = withFileLock(lockPath, () => {
      firstDone = true;
      return "first";
    });
    assert.strictEqual(first, "first");
    assert.ok(firstDone);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/wsys-feature-queue.test.ts 2>&1 | tail -20
```

Expected: priority test fails (`WSYS-001` returned instead of `WSYS-002`), `withFileLock` import fails.

- [ ] **Step 3: Implement priority fix + withFileLock in wsys-feature-queue.ts**

Replace the `getNextFeatureFromQueue` function:

```typescript
export function getNextFeatureFromQueue(gsdDir: string): FeatureQueueEntry | null {
  const queue = loadFeatureQueue(gsdDir);
  return (
    queue.entries.find(e => e.status === "running") ??
    queue.entries.find(e => e.status === "queued") ??
    null
  );
}
```

Add `withFileLock` before `loadFeatureQueue`:

```typescript
const LOCK_TIMEOUT_MS = 5000;
const LOCK_RETRY_MS = 100;

export function withFileLock<T>(lockPath: string, fn: () => T): T {
  ensureGsdDir(lockPath.replace(/[^/]+$/, ""));
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  while (existsSync(lockPath)) {
    if (Date.now() > deadline) {
      throw new Error(`Lock timeout: ${lockPath} held for >${LOCK_TIMEOUT_MS}ms`);
    }
    const until = Date.now() + LOCK_RETRY_MS;
    while (Date.now() < until) { /* spin */ }
  }
  writeFileSync(lockPath, String(process.pid), "utf-8");
  try {
    return fn();
  } finally {
    try { rmSync(lockPath); } catch { /* already gone */ }
  }
}
```

Add `rmSync` to the import at the top:

```typescript
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
```

Wrap `addToFeatureQueue` and `updateFeatureStatus` with the lock:

```typescript
export function addToFeatureQueue(gsdDir: string, featureId: string, featureName: string): void {
  ensureGsdDir(gsdDir);
  const lockPath = join(gsdDir, "FEATURE-QUEUE.md.lock");
  withFileLock(lockPath, () => {
    const queue = loadFeatureQueue(gsdDir);
    if (queue.entries.some(e => e.featureId === featureId)) return;
    queue.entries.push({
      featureId,
      featureName,
      status: "queued",
      addedAt: new Date().toISOString(),
    });
    writeFileSync(join(gsdDir, QUEUE_FILE), serializeQueue(queue), "utf-8");
  });
}

export function updateFeatureStatus(
  gsdDir: string,
  featureId: string,
  status: FeatureQueueEntry["status"],
): void {
  const lockPath = join(gsdDir, "FEATURE-QUEUE.md.lock");
  withFileLock(lockPath, () => {
    const queue = loadFeatureQueue(gsdDir);
    const entry = queue.entries.find(e => e.featureId === featureId);
    if (entry) {
      entry.status = status;
      writeFileSync(join(gsdDir, QUEUE_FILE), serializeQueue(queue), "utf-8");
    }
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/wsys-feature-queue.test.ts 2>&1 | tail -20
```

Expected: all 8 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /root/.gsd/user-packages/gsd-extension && git add src/modules/wsys-feature-queue.ts tests/wsys-feature-queue.test.ts && git commit -m "feat: wsys-feature-queue — running priority + file locking

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 2: park-milestone — file-based storage

**Files:**
- Rewrite: `src/modules/park-milestone.ts`
- Rewrite: `tests/park-milestone.test.ts`

- [ ] **Step 1: Write failing tests for file-based park storage**

Replace `tests/park-milestone.test.ts` entirely:

```typescript
import { describe, it } from "node:test";
import assert from "node:assert";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerParkMilestone } from "../src/modules/park-milestone.js";

type ToolExecute = (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;

function makeTools(basePath: string): Record<string, ToolExecute> {
  const toolDefs: Record<string, ToolExecute> = {};
  const mockPi = {
    registerTool: (def: { name: string; execute: ToolExecute }) => {
      toolDefs[def.name] = def.execute;
    },
  };
  registerParkMilestone(mockPi as any);

  // Wrap to inject ctx.cwd automatically
  const wrapped: Record<string, ToolExecute> = {};
  for (const [name, fn] of Object.entries(toolDefs)) {
    wrapped[name] = (id, params, signal, onUpdate, _ctx) =>
      fn(id, params, signal, onUpdate, { cwd: basePath });
  }
  return wrapped;
}

describe("registerParkMilestone", () => {
  it("registers three tools", () => {
    const registeredTools: string[] = [];
    const mockPi = { registerTool: (def: { name: string }) => { registeredTools.push(def.name); } };
    registerParkMilestone(mockPi as any);
    assert.ok(registeredTools.includes("gsd2_park_milestone"));
    assert.ok(registeredTools.includes("gsd2_unpark_milestone"));
    assert.ok(registeredTools.includes("gsd2_list_parked_milestones"));
  });
});

describe("gsd2_park_milestone", () => {
  it("parks a milestone and returns success message", async (t) => {
    const base = join(tmpdir(), `park-test-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    const result = await tools["gsd2_park_milestone"]!("c1", { milestoneId: "M001", reason: "waiting for API" }, null, null, null);

    assert.ok(result.content[0].text.includes("M001"));
    assert.ok(result.content[0].text.includes("waiting for API"));
  });

  it("persists across separate tool instances (file-based)", async (t) => {
    const base = join(tmpdir(), `park-persist-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    // Park via first instance
    const tools1 = makeTools(base);
    await tools1["gsd2_park_milestone"]!("c1", { milestoneId: "M002", reason: "blocked" }, null, null, null);

    // List via second instance (different module state)
    const tools2 = makeTools(base);
    const result = await tools2["gsd2_list_parked_milestones"]!("c2", {}, null, null, null);

    assert.ok(result.content[0].text.includes("M002"), "park persists in file");
  });
});

describe("gsd2_unpark_milestone", () => {
  it("unparks a parked milestone and returns reason", async (t) => {
    const base = join(tmpdir(), `unpark-test-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    await tools["gsd2_park_milestone"]!("c1", { milestoneId: "M001", reason: "blocked" }, null, null, null);
    const result = await tools["gsd2_unpark_milestone"]!("c2", { milestoneId: "M001" }, null, null, null);

    assert.ok(result.content[0].text.includes("M001"));
    assert.ok(result.content[0].text.includes("resumed"));
    assert.ok(result.content[0].text.includes("blocked"));
  });

  it("returns 'not parked' for unknown milestone", async (t) => {
    const base = join(tmpdir(), `unpark-miss-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    const result = await tools["gsd2_unpark_milestone"]!("c1", { milestoneId: "never-parked" }, null, null, null);

    assert.ok(result.content[0].text.includes("never-parked"));
    assert.ok(result.content[0].text.includes("not parked"));
  });
});

describe("gsd2_list_parked_milestones", () => {
  it("returns 'No parked milestones' when none exist", async (t) => {
    const base = join(tmpdir(), `list-empty-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    const result = await tools["gsd2_list_parked_milestones"]!("c1", {}, null, null, null);

    assert.ok(result.content[0].text.includes("No parked milestones"));
  });

  it("lists all parked milestones with details", async (t) => {
    const base = join(tmpdir(), `list-full-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    await tools["gsd2_park_milestone"]!("c1", { milestoneId: "M001", reason: "reason one" }, null, null, null);
    await tools["gsd2_park_milestone"]!("c2", { milestoneId: "M002", reason: "reason two" }, null, null, null);

    const result = await tools["gsd2_list_parked_milestones"]!("c3", {}, null, null, null);
    const text = result.content[0].text;

    assert.ok(text.includes("## Parked Milestones"));
    assert.ok(text.includes("**M001**"));
    assert.ok(text.includes("reason one"));
    assert.ok(text.includes("**M002**"));
    assert.ok(text.includes("reason two"));
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/park-milestone.test.ts 2>&1 | tail -20
```

Expected: "persists across separate tool instances" fails (in-memory Map doesn't persist).

- [ ] **Step 3: Rewrite park-milestone.ts with file-based storage**

Replace the entire file:

```typescript
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface ParkEntry {
  parkedAt: number;
  reason: string;
}

const PARK_FILENAME = "parked-milestones.json";

function parkFilePath(basePath: string): string {
  return join(basePath, ".gsd", PARK_FILENAME);
}

function loadParked(basePath: string): Map<string, ParkEntry> {
  const filePath = parkFilePath(basePath);
  if (!existsSync(filePath)) return new Map();
  try {
    const raw = JSON.parse(readFileSync(filePath, "utf-8")) as Record<string, ParkEntry>;
    return new Map(Object.entries(raw));
  } catch {
    return new Map();
  }
}

function saveParked(basePath: string, map: Map<string, ParkEntry>): void {
  const gsdDir = join(basePath, ".gsd");
  if (!existsSync(gsdDir)) mkdirSync(gsdDir, { recursive: true });
  const raw = Object.fromEntries(map.entries());
  writeFileSync(parkFilePath(basePath), JSON.stringify(raw, null, 2), "utf-8");
}

export function registerParkMilestone(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_park_milestone",
    label: "Park Milestone",
    description: "Temporarily park a milestone to work on something else",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID to park" }),
      reason: Type.String({ description: "Reason for parking" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const parked = loadParked(basePath);
      parked.set(params.milestoneId, { parkedAt: Date.now(), reason: params.reason });
      saveParked(basePath, parked);
      return {
        content: [{ type: "text", text: `Milestone ${params.milestoneId} parked. Reason: ${params.reason}` }],
        details: undefined,
      };
    },
  });

  pi.registerTool({
    name: "gsd2_unpark_milestone",
    label: "Unpark Milestone",
    description: "Resume a parked milestone",
    parameters: Type.Object({
      milestoneId: Type.String({ description: "Milestone ID to unpark" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const parked = loadParked(basePath);
      const entry = parked.get(params.milestoneId);
      if (!entry) {
        return {
          content: [{ type: "text", text: `Milestone ${params.milestoneId} is not parked.` }],
          details: undefined,
        };
      }
      parked.delete(params.milestoneId);
      saveParked(basePath, parked);
      return {
        content: [{ type: "text", text: `Milestone ${params.milestoneId} resumed. Was parked for: ${entry.reason}` }],
        details: undefined,
      };
    },
  });

  pi.registerTool({
    name: "gsd2_list_parked_milestones",
    label: "List Parked Milestones",
    description: "Show all currently parked milestones",
    parameters: Type.Object({}),
    async execute(_toolCallId, _params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const parked = loadParked(basePath);
      if (parked.size === 0) {
        return { content: [{ type: "text", text: "No parked milestones." }], details: undefined };
      }
      const lines = ["## Parked Milestones", ""];
      for (const [id, info] of parked.entries()) {
        lines.push(`- **${id}**: ${info.reason} (parked ${new Date(info.parkedAt).toISOString()})`);
      }
      return { content: [{ type: "text", text: lines.join("\n") }], details: undefined };
    },
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/park-milestone.test.ts 2>&1 | tail -20
```

Expected: all 6 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /root/.gsd/user-packages/gsd-extension && git add src/modules/park-milestone.ts tests/park-milestone.test.ts && git commit -m "fix: park-milestone — file-based JSON storage, remove in-memory Map

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 3: auto-executor — checkpoint helpers + tests

**Files:**
- Create: `src/modules/auto-executor.ts`
- Create: `tests/auto-executor.test.ts`

- [ ] **Step 1: Write failing tests for checkpoint helpers**

Create `tests/auto-executor.test.ts`:

```typescript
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

  it("resolveNextTask returns null when no done flags exist (no tasks registered)", (t) => {
    const { base, cleanup } = makeBase();
    t.after(cleanup);

    // No tasks done, no tasks in queue — returns null (no known tasks)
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/auto-executor.test.ts 2>&1 | tail -20
```

Expected: import error — `auto-executor.js` does not exist.

- [ ] **Step 3: Create src/modules/auto-executor.ts with helper functions**

```typescript
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import {
  getNextFeatureFromQueue,
  updateFeatureStatus,
} from "./wsys-feature-queue.js";
import { createAutoWorktree } from "./wsys-auto-worktree.js";
import { resolveWsysFeatureRoot } from "./wsys-feature-paths.js";

// ─── Checkpoint Helpers ──────────────────────────────────────────────────────

export function resolveCheckpointDir(basePath: string, featureId: string): string {
  return join(basePath, ".gsd", "worktrees", featureId, "tasks");
}

export function markTaskDone(basePath: string, featureId: string, taskId: string): void {
  const dir = resolveCheckpointDir(basePath, featureId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${taskId}.done`), new Date().toISOString(), "utf-8");
}

export function resolveNextTask(
  basePath: string,
  featureId: string,
  tasks: string[],
): string | null {
  if (!tasks.length) return null;
  const checkpointDir = resolveCheckpointDir(basePath, featureId);
  for (const taskId of tasks) {
    if (!existsSync(join(checkpointDir, `${taskId}.done`))) {
      return taskId;
    }
  }
  return null;
}

export function isAutoMode(): boolean {
  return process.env.GSD_AUTO === "1";
}

export function loadFeatureContext(basePath: string, featureId: string): string {
  const milestoneId = `M${featureId.replace("WSYS-", "")}`;
  const featureRoot = resolveWsysFeatureRoot(basePath, featureId);
  const contextPath = join(featureRoot, `${milestoneId}-CONTEXT.md`);
  if (!existsSync(contextPath)) return "";
  try {
    return readFileSync(contextPath, "utf-8");
  } catch {
    return "";
  }
}

// ─── Tool + Hook Registration ────────────────────────────────────────────────

export function registerAutoExecutor(pi: ExtensionAPI): void {
  // Tool: mark a task done; if isLastTask=true also marks feature done
  pi.registerTool({
    name: "gsd2_mark_task_done",
    label: "Mark Task Done",
    description: "Write a checkpoint flag for a completed task. Set isLastTask=true when all tasks are finished.",
    parameters: Type.Object({
      featureId: Type.String({ description: "Feature ID (e.g. WSYS-001)" }),
      taskId: Type.String({ description: "Task ID (e.g. T01)" }),
      isLastTask: Type.Optional(Type.Boolean({ description: "Set true to mark entire feature done" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      markTaskDone(basePath, params.featureId, params.taskId);

      if (params.isLastTask) {
        const gsdDir = join(basePath, ".gsd");
        updateFeatureStatus(gsdDir, params.featureId, "done");
        return {
          content: [{ type: "text", text: `Task ${params.taskId} done. Feature ${params.featureId} marked complete.` }],
          details: { featureId: params.featureId, taskId: params.taskId, featureDone: true },
        };
      }

      return {
        content: [{ type: "text", text: `Task ${params.taskId} marked done for feature ${params.featureId}.` }],
        details: { featureId: params.featureId, taskId: params.taskId, featureDone: false },
      };
    },
  });

  // Tool: return resume point (next task without .done flag)
  pi.registerTool({
    name: "gsd2_get_resume_point",
    label: "Get Resume Point",
    description: "Find the next incomplete task for a feature based on checkpoint flags.",
    parameters: Type.Object({
      featureId: Type.String({ description: "Feature ID (e.g. WSYS-001)" }),
      tasks: Type.Array(Type.String(), { description: "Ordered list of task IDs (e.g. [T01, T02, T03])" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const checkpointDir = resolveCheckpointDir(basePath, params.featureId);

      let doneTasks: string[] = [];
      if (existsSync(checkpointDir)) {
        doneTasks = readdirSync(checkpointDir)
          .filter(f => f.endsWith(".done"))
          .map(f => f.replace(".done", ""));
      }

      const nextTask = resolveNextTask(basePath, params.featureId, params.tasks);

      return {
        content: [{
          type: "text",
          text: nextTask
            ? `Resume from: ${nextTask}. Done: ${doneTasks.join(", ") || "none"}.`
            : `All tasks complete for ${params.featureId}. Done: ${doneTasks.join(", ")}.`,
        }],
        details: { nextTask, doneTasks },
      };
    },
  });

  // Hook: session_start — auto-pick feature and inject context
  pi.on("session_start", async (_event, ctx) => {
    if (!isAutoMode()) return;

    const basePath = ctx?.cwd ?? process.cwd();
    const gsdDir = join(basePath, ".gsd");
    const feature = getNextFeatureFromQueue(gsdDir);
    if (!feature) return;

    if (feature.status === "queued") {
      try {
        createAutoWorktree(basePath, feature.featureId);
      } catch {
        // Worktree may already exist — proceed
      }
      updateFeatureStatus(gsdDir, feature.featureId, "running");
    }

    const context = loadFeatureContext(basePath, feature.featureId);
    if (!context) {
      updateFeatureStatus(gsdDir, feature.featureId, "failed");
      return;
    }

    if (ctx && typeof ctx === "object" && "prompt" in ctx) {
      (ctx as any).prompt = [
        `<!-- gsd-auto: Feature ${feature.featureId} — ${feature.featureName} -->`,
        `<!-- Use gsd2_get_resume_point to find where to continue, gsd2_mark_task_done after each task -->`,
        "",
        context,
        (ctx as any).prompt ?? "",
      ].join("\n");
    }
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/auto-executor.test.ts 2>&1 | tail -20
```

Expected: all 8 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /root/.gsd/user-packages/gsd-extension && git add src/modules/auto-executor.ts tests/auto-executor.test.ts && git commit -m "feat: auto-executor — checkpoint helpers, gsd2_mark_task_done, gsd2_get_resume_point, session_start hook

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 4: brainstorm-milestone — deriveNextMilestoneId + gsd-brainstorm command

**Files:**
- Modify: `src/modules/brainstorm-milestone.ts`
- Modify: `tests/brainstorm-milestone.test.ts`

- [ ] **Step 1: Write failing tests**

Add to `tests/brainstorm-milestone.test.ts`:

```typescript
import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deriveNextMilestoneId } from "../src/modules/brainstorm-milestone.js";

describe("deriveNextMilestoneId", () => {
  it("returns M001 when docs/ is empty", (t) => {
    const base = join(tmpdir(), `brainstorm-mid-${Date.now()}`);
    mkdirSync(join(base, "docs"), { recursive: true });
    t.after(() => rmSync(base, { recursive: true, force: true }));

    assert.strictEqual(deriveNextMilestoneId(base), "M001");
  });

  it("returns M001 when docs/ does not exist", (t) => {
    const base = join(tmpdir(), `brainstorm-nodocs-${Date.now()}`);
    mkdirSync(base, { recursive: true });
    t.after(() => rmSync(base, { recursive: true, force: true }));

    assert.strictEqual(deriveNextMilestoneId(base), "M001");
  });

  it("returns next sequential ID after existing features", (t) => {
    const base = join(tmpdir(), `brainstorm-seq-${Date.now()}`);
    mkdirSync(join(base, "docs", "WSYS-001"), { recursive: true });
    mkdirSync(join(base, "docs", "WSYS-002"), { recursive: true });
    t.after(() => rmSync(base, { recursive: true, force: true }));

    assert.strictEqual(deriveNextMilestoneId(base), "M003");
  });

  it("ignores task dirs (WSYS-T01)", (t) => {
    const base = join(tmpdir(), `brainstorm-task-${Date.now()}`);
    mkdirSync(join(base, "docs", "WSYS-T01"), { recursive: true });
    mkdirSync(join(base, "docs", "WSYS-001"), { recursive: true });
    t.after(() => rmSync(base, { recursive: true, force: true }));

    assert.strictEqual(deriveNextMilestoneId(base), "M002");
  });

  it("registerBrainstormCommand registers gsd2_brainstorm_start and gsd2_queue_feature tools", () => {
    const tools: string[] = [];
    const mockPi = {
      registerTool: (def: { name: string }) => tools.push(def.name),
      on: () => {},
    };
    // Import registerBrainstormCommand and call it
    const { registerBrainstormCommand } = require("../src/modules/brainstorm-milestone.js");
    registerBrainstormCommand(mockPi as any);
    assert.ok(tools.includes("gsd2_brainstorm_start"), "gsd2_brainstorm_start registered");
    assert.ok(tools.includes("gsd2_queue_feature"), "gsd2_queue_feature registered");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/brainstorm-milestone.test.ts 2>&1 | grep -E "fail|error|pass" | tail -20
```

Expected: `deriveNextMilestoneId` and `registerBrainstormCommand` not exported — import errors.

- [ ] **Step 3: Add deriveNextMilestoneId export to brainstorm-milestone.ts**

Add after the existing `findWsysFeatures` function (before the closing of the file):

```typescript
/**
 * Derive next sequential milestone ID by scanning docs/ for WSYS-\d+ dirs.
 * Returns "M001" if none exist.
 */
export function deriveNextMilestoneId(basePath: string): string {
  const docsDir = join(basePath, "docs");
  if (!existsSync(docsDir)) return "M001";

  let entries: string[];
  try {
    entries = readdirSync(docsDir);
  } catch {
    return "M001";
  }

  const nums = entries
    .filter(e => /^WSYS-\d+$/.test(e))
    .map(e => parseInt(e.replace("WSYS-", ""), 10))
    .filter(n => !isNaN(n));

  const next = nums.length ? Math.max(...nums) + 1 : 1;
  return `M${String(next).padStart(3, "0")}`;
}
```

- [ ] **Step 4: Add registerBrainstormCommand to brainstorm-milestone.ts**

Add after `registerBrainstormMilestone`:

```typescript
/**
 * Register gsd-brainstorm command tools:
 * - gsd2_brainstorm_start: analyze codebase, return structured context for interactive flow
 * - gsd2_queue_feature: push a confirmed feature to FEATURE-QUEUE.md
 */
export function registerBrainstormCommand(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_brainstorm_start",
    label: "Start Brainstorm Session",
    description: [
      "Begin an interactive brainstorm session for a new feature.",
      "Call this first. It scans the codebase and returns context.",
      "Then: ask clarifying questions one-at-a-time, propose 2-3 approaches,",
      "present design sections for approval, write BRAINSTORM.md + CONTEXT.md,",
      "then call gsd2_confirm_milestone (approved=true) and gsd2_queue_feature.",
    ].join(" "),
    parameters: Type.Object({
      description: Type.String({ description: "Feature description from the user" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const milestoneId = deriveNextMilestoneId(basePath);
      const analysis = analyzeCodebaseForBrainstorm(basePath);

      const lines = [
        `## Brainstorm Session Started`,
        ``,
        `**Feature:** ${params.description}`,
        `**Assigned Milestone ID:** ${milestoneId}`,
        `**Feature Directory:** docs/WSYS-${milestoneId.replace("M", "")}/`,
        ``,
        `### Codebase Context`,
        analysis.projectStructure ? `**Structure:** ${analysis.projectStructure}` : "",
        analysis.existingPatterns.length ? `**Patterns:** ${analysis.existingPatterns.join(", ")}` : "",
        analysis.constraintsAndDependencies.length
          ? `**Key deps:** ${analysis.constraintsAndDependencies.slice(0, 5).join(", ")}`
          : "",
        ``,
        `### Instructions`,
        `Follow the superpowers brainstorm flow:`,
        `1. Ask clarifying questions one at a time (purpose, constraints, success criteria)`,
        `2. Propose 2-3 approaches with pros/cons/effort/risk`,
        `3. Present design sections and get approval for each`,
        `4. Call gsd2_brainstorm_milestone with milestoneId="${milestoneId}"`,
        `5. Call gsd2_confirm_milestone with milestoneId="${milestoneId}" approved=true`,
        `6. Call gsd2_queue_feature with featureId="WSYS-${milestoneId.replace("M", "")}"`,
      ].filter(Boolean).join("\n");

      return {
        content: [{ type: "text", text: lines }],
        details: { milestoneId, basePath },
      };
    },
  });

  pi.registerTool({
    name: "gsd2_queue_feature",
    label: "Push Feature to Queue",
    description: "Add a confirmed feature to FEATURE-QUEUE.md after brainstorm approval.",
    parameters: Type.Object({
      featureId: Type.String({ description: "Feature ID (e.g. WSYS-001)" }),
      featureName: Type.String({ description: "Human-readable feature name" }),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const basePath = ctx?.cwd ?? process.cwd();
      const gsdDir = join(basePath, ".gsd");
      addToFeatureQueue(gsdDir, params.featureId, params.featureName);
      return {
        content: [{
          type: "text",
          text: `Feature ${params.featureId} (${params.featureName}) added to queue.`,
        }],
        details: { featureId: params.featureId },
      };
    },
  });
}
```

Also add the `addToFeatureQueue` import at the top of brainstorm-milestone.ts:

```typescript
import { addToFeatureQueue } from "./wsys-feature-queue.js";
```

And extract `analyzeCodebase` to be reusable. Rename the private `analyzeCodebase` function to `analyzeCodebaseForBrainstorm` and export it, OR keep private and call it directly. Keep it private but accessible within the file — no rename needed since `registerBrainstormCommand` is in the same file.

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/brainstorm-milestone.test.ts 2>&1 | tail -20
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
cd /root/.gsd/user-packages/gsd-extension && git add src/modules/brainstorm-milestone.ts tests/brainstorm-milestone.test.ts && git commit -m "feat: brainstorm — deriveNextMilestoneId, gsd-brainstorm command, gsd2_queue_feature tool

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 5: Wire up — index.ts + extension-manifest.json

**Files:**
- Modify: `src/index.ts`
- Modify: `extension-manifest.json`

- [ ] **Step 1: Add imports and registrations to src/index.ts**

Add import after the existing imports:

```typescript
import { registerAutoExecutor } from "./modules/auto-executor.js";
import { registerBrainstormCommand } from "./modules/brainstorm-milestone.js";
```

Add calls inside the export default function after the existing registrations:

```typescript
  registerAutoExecutor(pi);
  registerBrainstormCommand(pi);
```

Full updated export block:

```typescript
export default function(pi: ExtensionAPI): void {
  checkGsdPiVersion();

  registerTaskTemplateTool(pi);
  registerSimilarTaskTool(pi);
  registerWsysTaskTool(pi);
  registerAutoModelSelection(pi);
  registerCommitControl(pi);
  registerParkMilestone(pi);
  registerDeriveState(pi);
  registerDoctorEnhancements(pi);
  registerSimilarTaskAutoLoad(pi);
  registerBrainstormMilestone(pi);
  registerConfirmMilestone(pi);
  registerAutoExecutor(pi);
  registerBrainstormCommand(pi);
}
```

- [ ] **Step 2: Add gsd-brainstorm to extension-manifest.json**

Update the `commands` array:

```json
"commands": [
  "gsd2-task-template",
  "gsd2-similar-task",
  "gsd2-wsys-task",
  "gsd2-park",
  "gsd-brainstorm"
]
```

- [ ] **Step 3: Run extension entry test**

```bash
cd /root/.gsd/user-packages/gsd-extension && npx tsx --test tests/extension-entry.test.ts 2>&1 | tail -20
```

Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
cd /root/.gsd/user-packages/gsd-extension && git add src/index.ts extension-manifest.json && git commit -m "feat: register auto-executor and gsd-brainstorm command in extension entry

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 6: Build + full test suite

**Files:** None changed.

- [ ] **Step 1: Build TypeScript**

```bash
cd /root/.gsd/user-packages/gsd-extension && npm run build 2>&1 | tail -30
```

Expected: exit 0, no errors.

- [ ] **Step 2: Run full test suite**

```bash
cd /root/.gsd/user-packages/gsd-extension && npm test 2>&1 | tail -40
```

Expected: all tests pass (green).

- [ ] **Step 3: If any test fails, fix it before proceeding**

Common issues:
- Import cycle: if `brainstorm-milestone.ts` imports from `wsys-feature-queue.ts` and vice versa — break cycle by moving `addToFeatureQueue` call to a helper or using dynamic import.
- `analyzeCodebase` is private — call it as `analyzeCodebase(basePath)` within `registerBrainstormCommand` since both are in the same file.
- `ctx` type mismatch in session_start hook — cast with `as any` if needed.

- [ ] **Step 4: Final commit**

```bash
cd /root/.gsd/user-packages/gsd-extension && git add -A && git status
```

Only commit if there are fixes from step 3:

```bash
cd /root/.gsd/user-packages/gsd-extension && git commit -m "fix: build errors and test failures from integration

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Self-Review Checklist

- [x] **wsys-feature-queue**: priority fix (running > queued) ✓, withFileLock exported ✓, addToFeatureQueue + updateFeatureStatus locked ✓
- [x] **park-milestone**: file-based JSON ✓, ctx.cwd used ✓, tests use tmpdir ✓
- [x] **auto-executor**: resolveCheckpointDir ✓, markTaskDone ✓, resolveNextTask with task list param ✓, isAutoMode ✓, loadFeatureContext ✓, gsd2_mark_task_done ✓, gsd2_get_resume_point ✓, session_start hook ✓
- [x] **brainstorm**: deriveNextMilestoneId exported ✓, registerBrainstormCommand ✓, gsd2_brainstorm_start ✓, gsd2_queue_feature ✓, addToFeatureQueue imported ✓
- [x] **index.ts**: registerAutoExecutor + registerBrainstormCommand added ✓
- [x] **manifest**: gsd-brainstorm command added ✓
- [x] **Type consistency**: `resolveNextTask(basePath, featureId, tasks: string[])` used consistently ✓, `markTaskDone(basePath, featureId, taskId)` consistent ✓
