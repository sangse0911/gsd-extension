import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import type { TaskTemplateInfo } from "../shared/types.js";
import { createWsysTaskDirectory } from "./wsys-task.js";

/**
 * Generate markdown content for a WSYS-taskid template file.
 */
export function generateTaskTemplateContent(info: TaskTemplateInfo): string {
  const lines: string[] = [];

  lines.push(`# ${info.taskId}: ${info.title}`);
  lines.push("");
  lines.push(`**Milestone:** ${info.milestoneId}`);
  lines.push(`**Slice:** ${info.sliceId}`);
  if (info.estimate) {
    lines.push(`**Estimate:** ${info.estimate}`);
  }
  lines.push("");

  if (info.services && info.services.length > 0) {
    lines.push("## Affected Services");
    lines.push("");
    for (const service of info.services) {
      lines.push(`- ${service}`);
    }
    lines.push("");
  }

  lines.push("## Description");
  lines.push("");
  lines.push(info.description);
  lines.push("");

  if (info.inputs && info.inputs.length > 0) {
    lines.push("## Inputs");
    lines.push("");
    for (const input of info.inputs) {
      lines.push(`- \`${input}\``);
    }
    lines.push("");
  }

  if (info.expectedOutput && info.expectedOutput.length > 0) {
    lines.push("## Expected Output");
    lines.push("");
    for (const output of info.expectedOutput) {
      lines.push(`- \`${output}\``);
    }
    lines.push("");
  }

  lines.push("## Verification");
  lines.push("");
  lines.push("- [ ] Task template generated and filed");
  lines.push("- [ ] Affected services identified");
  if (info.inputs && info.inputs.length > 0) {
    lines.push("- [ ] Input dependencies verified");
  }
  if (info.expectedOutput && info.expectedOutput.length > 0) {
    lines.push("- [ ] Expected outputs confirmed");
  }
  lines.push("");

  return lines.join("\n");
}

export function registerTaskTemplateTool(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_task_template",
    label: "Generate Task Template",
    description: "Generate a WSYS task template from task metadata",
    parameters: Type.Object({
      taskId: Type.String({ description: "Task ID (e.g. T01)" }),
      title: Type.String({ description: "Task title" }),
      description: Type.String({ description: "Task description" }),
      milestoneId: Type.String({ description: "Parent milestone ID" }),
      sliceId: Type.String({ description: "Parent slice ID" }),
      estimate: Type.Optional(Type.String()),
      services: Type.Optional(Type.Array(Type.String())),
      inputs: Type.Optional(Type.Array(Type.String())),
      expectedOutput: Type.Optional(Type.Array(Type.String())),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const info: TaskTemplateInfo = {
        taskId: params.taskId,
        title: params.title,
        description: params.description,
        milestoneId: params.milestoneId,
        sliceId: params.sliceId,
        estimate: params.estimate,
        services: params.services,
        inputs: params.inputs,
        expectedOutput: params.expectedOutput,
      };

      const result = createWsysTaskDirectory(ctx.cwd, params.taskId, info);

      return {
        content: [
          {
            type: "text",
            text: result.created
              ? `Created WSYS task directory: ${result.dirPath}\nTemplate: ${result.templatePath}`
              : `WSYS task directory already exists: ${result.dirPath}`,
          },
        ],
        details: {},
      };
    },
  });
}
