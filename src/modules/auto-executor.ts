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

  pi.on("session_start", async (_event: any, ctx: any) => {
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
