import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import type { WsysTaskResult, TaskTemplateInfo } from "../shared/types.js";
import { generateTaskTemplateContent } from "./task-template.js";
import { resolveWsysTaskPath } from "../shared/paths.js";

/**
 * Create a WSYS task directory and populate it with a template file.
 *
 * Idempotent: if the directory already exists, does not overwrite.
 */
export function createWsysTaskDirectory(
  basePath: string,
  taskId: string,
  info: TaskTemplateInfo,
): WsysTaskResult {
  const dirPath = resolveWsysTaskPath(basePath, taskId);
  const templatePath = join(dirPath, `${taskId}-TEMPLATE.md`);

  if (existsSync(templatePath)) {
    return { taskId, dirPath, templatePath, created: false };
  }

  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
  }

  const content = generateTaskTemplateContent({ ...info, taskId });
  writeFileSync(templatePath, content, "utf-8");

  return { taskId, dirPath, templatePath, created: true };
}

export function registerWsysTaskTool(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_wsys_task_create",
    label: "Create WSYS Task Directory",
    description: "Create a WSYS task directory with template",
    parameters: Type.Object({
      taskId: Type.String({ description: "Task ID (e.g. T01)" }),
      title: Type.String({ description: "Task title" }),
      description: Type.String({ description: "Task description" }),
      milestoneId: Type.String(),
      sliceId: Type.String(),
      estimate: Type.Optional(Type.String()),
      services: Type.Optional(Type.Array(Type.String())),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const result = createWsysTaskDirectory(ctx.cwd, params.taskId, {
        taskId: params.taskId,
        title: params.title,
        description: params.description,
        milestoneId: params.milestoneId,
        sliceId: params.sliceId,
        estimate: params.estimate,
        services: params.services,
      });

      return {
        content: [
          {
            type: "text",
            text: result.created
              ? `Created: ${result.dirPath}`
              : `Already exists: ${result.dirPath}`,
          },
        ],
        details: {},
      };
    },
  });
}
