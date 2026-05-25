# Design: gsd-extension v2 — Auto Executor + Interactive Brainstorm + Checkpoints

**Date:** 2026-05-25
**Status:** Approved

---

## Overview

Nâng cấp `gsd-2-extensions` theo 3 hướng:

1. **Auto Executor (Tab 1)**: gsd chạy auto mode, poll queue, resume từ checkpoint — không restart từ đầu khi có interrupt/bug fix.
2. **Interactive Brainstorm (Tab 2/3)**: command `gsd-brainstorm` chạy full superpowers flow → push to queue khi approved.
3. **Fixes**: park-milestone dùng file-based storage, wsys-feature-queue có file locking.

**Nguyên tắc:** Không thay đổi luồng đang có. Chỉ add modules mới + extend modules cần fix.

---

## Architecture

### Tab 1 — Auto Executor

```
gsd (auto mode) → session_start hook
  → pick next feature: ưu tiên "running" (resume) trước, sau đó "queued" (new)

  IF "running" (resume):
    → attach vào worktree đã tồn tại
    → scan .gsd/worktrees/WSYS-XXX/tasks/*.done
    → skip tasks đã có .done flag
    → resume từ task đầu tiên chưa có flag

  PER TASK:
    → execute task
    → on complete: write .gsd/worktrees/WSYS-XXX/tasks/TXX.done
    → if all tasks done → updateFeatureStatus("done")

  ON INTERRUPT / BUG FIX:
    → feature status giữ "running"
    → .done flags giữ nguyên
    → next session resume từ task tiếp theo

  WORKTREE: giữ nguyên sau done — user review + delete thủ công
```

### Tab 2/3 — Interactive Brainstorm

```
user: gsd-brainstorm "implement X for purpose Y"

  1. Scan codebase context (project structure, deps, patterns, prior tasks)
  2. Clarifying questions — one at a time
  3. Propose 2-3 approaches + recommendation
  4. Present design sections — get approval each section
  5. Write BRAINSTORM.md + CONTEXT.md vào docs/WSYS-XXX/
  6. Confirm → addToFeatureQueue(featureId, featureName)
```

Milestone ID được derive tự động từ brainstorm content. User không cần specify.

---

## Checkpoint Structure

```
.gsd/
  worktrees/
    WSYS-001/
      tasks/
        T01.done    ← done, skip
        T02.done    ← done, skip
        # T03       ← không có .done → resume từ đây
  parked-milestones.json   ← file-based park storage
```

---

## File Changes

### New

| File | Purpose |
|------|---------|
| `src/modules/auto-executor.ts` | Tab 1 session_start hook, queue polling, checkpoint logic |

### Extended (backward-compatible)

| File | Change |
|------|--------|
| `src/modules/brainstorm-milestone.ts` | Add `registerBrainstormCommand()` cho `gsd-brainstorm` — superpowers interactive flow + auto queue push. Existing tools unchanged. |
| `src/modules/wsys-feature-queue.ts` | Add file locking (`.lock` file) cho concurrent Tab 1 + Tab 2/3 write |

### Fixed

| File | Fix |
|------|-----|
| `src/modules/park-milestone.ts` | Replace in-memory `Map<>` với `.gsd/parked-milestones.json` |

### Unchanged

`wsys-auto-worktree.ts`, `wsys-task.ts`, `wsys-feature-init.ts`, `wsys-feature-paths.ts`, `task-template.ts`, `similar-task.ts`, `commit-control.ts`, `derive-state.ts`, `doctor-enhancements.ts`, `confirm-milestone.ts`

---

## Module Specs

### `auto-executor.ts`

```typescript
// Hook: session_start
pi.on("session_start", async (event, ctx) => {
  if (!isAutoMode(ctx)) return;

  const feature = getNextFeatureFromQueue(gsdDir);  // "running" first (resume), then "queued" (new)
  if (!feature) return;

  if (feature.status === "queued") {
    createAutoWorktree(basePath, feature.featureId);
    updateFeatureStatus(gsdDir, feature.featureId, "running");
  }

  const nextTask = resolveNextTask(basePath, feature.featureId);
  if (!nextTask) {
    updateFeatureStatus(gsdDir, feature.featureId, "done");
    return;
  }

  const contextMd = loadFeatureContext(basePath, feature.featureId);
  // inject context + task into session
});

// Checkpoint helpers
function resolveNextTask(basePath, featureId): string | null
  // scan .gsd/worktrees/featureId/tasks/*.done
  // return first task without .done

function markTaskDone(basePath, featureId, taskId): void
  // write .gsd/worktrees/featureId/tasks/taskId.done

function isAutoMode(ctx): boolean
  // check ctx.flags or env GSD_AUTO=1
```

**Tool: `gsd2_mark_task_done`** — agent gọi sau khi hoàn thành 1 task để ghi .done flag.

**Tool: `gsd2_get_resume_point`** — trả về task tiếp theo cần làm cho feature hiện tại.

### `brainstorm-milestone.ts` — Extension

Add command `gsd-brainstorm`:

```
gsd-brainstorm [description]

Flow:
  1. analyzeCodebase() — scan top-level structure, deps, prior WSYS tasks
  2. Interactive Q&A loop (one question at a time):
     - Purpose / goal
     - Constraints
     - Success criteria
  3. generateApproaches() — 2-3 options with pros/cons/effort/risk
  4. recommendApproach() — present recommendation with reasoning
  5. Design sections (get approval each):
     - Architecture
     - Components & data flow
     - Error handling
     - Testing approach
  6. deriveMillestoneId() — auto-generate từ brainstorm content
  7. initWsysFeature() + write BRAINSTORM.md + CONTEXT.md
  8. confirmBrainstorm() → addToFeatureQueue()
```

Existing tool `gsd2_brainstorm_milestone` và hook `before_agent_start` giữ nguyên.

### `wsys-feature-queue.ts` — File Locking

```typescript
// Wrap write operations với simple lock:
function withFileLock<T>(lockPath: string, fn: () => T): T {
  // write lockPath, run fn(), delete lockPath
  // if lock exists: wait up to 5s with 100ms retry
}
```

Lock file: `FEATURE-QUEUE.md.lock` trong cùng thư mục.

### `park-milestone.ts` — File-based Storage

Replace:
```typescript
const PARKED_MILESTONES = new Map<string, ...>();
```

With:
```typescript
const PARK_FILE = ".gsd/parked-milestones.json";

function loadParked(basePath): Map<string, ParkEntry>
function saveParked(basePath, map): void
```

---

## `extension-manifest.json` Changes

```json
"provides": {
  "commands": [
    "gsd2-task-template",
    "gsd2-similar-task",
    "gsd2-wsys-task",
    "gsd2-park",
    "gsd-brainstorm"    ← NEW
  ]
}
```

---

## Error Handling

| Scenario | Behavior |
|----------|---------|
| Queue empty (auto mode) | Hook returns early, gsd continues normally |
| Worktree already exists for "queued" feature | Reuse existing worktree, update status |
| CONTEXT.md missing for "running" feature | Log warning, skip feature, mark "failed" |
| All tasks have .done flags | Mark feature "done", pick next queued |
| File lock timeout (>5s) | Throw error with message, do not write |
| Park file write error | Surface error to user via tool response |

---

## Testing

- `auto-executor.test.ts` — checkpoint scan, task skip, status transitions
- `wsys-feature-queue.test.ts` — extend với lock contention tests
- `park-milestone.test.ts` — replace mock Map với temp file tests
- `brainstorm-milestone.test.ts` — extend với command registration test

---

## Assumptions

- Mỗi tab brainstorm 1 feature độc lập — user đảm bảo không 2 tab cùng brainstorm 1 feature
- ID conflict không xảy ra: mỗi `gsd-brainstorm` tạo dir riêng (`docs/WSYS-XXX/`) trước khi push queue
- File lock chỉ cần cho queue write (Tab 1 read vs Tab 2/3 write), không cần cho dir creation

## Non-Goals

- Merge worktree into main (thủ công)
- Delete worktree (thủ công)
- Configure which AI CLI to use (gsd handles this)
- Backward-incompatible changes to existing tools/hooks
