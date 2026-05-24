import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type {
  DetectedReference,
  SimilarTask,
  SimilarTaskContextEntry,
  WsysPrefs,
} from "../shared/types.js";
import { resolveWsysTaskPath, resolveWsysTaskRoot } from "../shared/paths.js";

const EXPLICIT_WSYS_RE = /WSYS-(T\d+)(?:-TEMPLATE)?\b/gi;
const IMPLICIT_TASK_RE = /\b(?:task|similar\s+to|like|làm\s+giống|tương\s+tự)\s+(T\d+)\b/gi;

export function detectTaskReferences(text: string): DetectedReference[] {
  const byTaskId = new Map<string, DetectedReference>();

  let m: RegExpExecArray | null;

  EXPLICIT_WSYS_RE.lastIndex = 0;
  while ((m = EXPLICIT_WSYS_RE.exec(text)) !== null) {
    const taskId = m[1].toUpperCase();
    byTaskId.set(taskId, {
      taskId,
      confidence: "high",
      matchType: "explicit-wsys",
    });
  }

  IMPLICIT_TASK_RE.lastIndex = 0;
  while ((m = IMPLICIT_TASK_RE.exec(text)) !== null) {
    const taskId = m[1].toUpperCase();
    if (!byTaskId.has(taskId)) {
      byTaskId.set(taskId, {
        taskId,
        confidence: "medium",
        matchType: "implicit-task",
      });
    }
  }

  return Array.from(byTaskId.values());
}

export function loadTaskTemplateById(
  basePath: string,
  taskId: string,
  prefs?: WsysPrefs,
): string | null {
  const dirPath = resolveWsysTaskPath(basePath, taskId, prefs);
  const templatePath = join(dirPath, `${taskId}-TEMPLATE.md`);

  if (!existsSync(templatePath)) {
    return null;
  }

  try {
    return readFileSync(templatePath, "utf-8");
  } catch {
    return null;
  }
}

export function findSimilarTasksByService(
  basePath: string,
  services: string[],
  prefs?: WsysPrefs,
): SimilarTask[] {
  if (!services.length) return [];

  const root = resolveWsysTaskRoot(basePath, prefs);
  if (!existsSync(root)) return [];

  const results: SimilarTask[] = [];
  const serviceSet = new Set(services.map(s => s.toLowerCase()));

  let entries: string[];
  try {
    entries = readdirSync(root);
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (!entry.startsWith("WSYS-")) continue;
    const taskId = entry.slice(5);
    if (!taskId) continue;

    const templatePath = join(root, entry, `${taskId}-TEMPLATE.md`);
    if (!existsSync(templatePath)) continue;

    let content: string;
    try {
      content = readFileSync(templatePath, "utf-8");
    } catch {
      continue;
    }

    const taskServices = extractServicesFromTemplate(content);
    const hasOverlap = taskServices.some(s => serviceSet.has(s.toLowerCase()));
    if (!hasOverlap) continue;

    const title = extractTitleFromTemplate(content) || `${taskId} (untitled)`;

    results.push({
      taskId,
      templatePath,
      title,
      services: taskServices,
      content,
    });
  }

  return results;
}

function extractServicesFromTemplate(content: string): string[] {
  const match = content.match(/##\s+Affected\s+Services\s*\n+((?:-\s+.+\n?)+)/i);
  if (!match) return [];

  return match[1]
    .split("\n")
    .map(line => line.replace(/^-\s+/, "").trim())
    .filter(Boolean);
}

function extractTitleFromTemplate(content: string): string | null {
  const match = content.match(/^#\s+[^:]+:\s*(.+)$/m);
  return match ? match[1].trim() : null;
}

export function buildSimilarTaskContext(
  entries: SimilarTaskContextEntry[],
): string {
  if (!entries.length) return "";

  const lines: string[] = [];
  lines.push("");
  lines.push("<!-- Similar-task context auto-loaded -->");
  lines.push("## Related Task Documentation");
  lines.push("");
  lines.push("The following prior task documentation was detected as relevant:");
  lines.push("");

  for (const entry of entries) {
    lines.push(`### ${entry.taskId}: ${entry.title}`);
    if (entry.services.length > 0) {
      lines.push(`**Affected Services:** ${entry.services.join(", ")}`);
    }
    lines.push("");
    const trimmed = entry.content.trim();
    lines.push(trimmed);
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  return lines.join("\n");
}

export function resolveReferencedTasks(
  basePath: string,
  text: string,
  prefs?: WsysPrefs,
): SimilarTaskContextEntry[] {
  const refs = detectTaskReferences(text);
  const entries: SimilarTaskContextEntry[] = [];

  for (const ref of refs) {
    const content = loadTaskTemplateById(basePath, ref.taskId, prefs);
    if (!content) continue;

    const title = extractTitleFromTemplate(content) || `${ref.taskId} (untitled)`;
    const services = extractServicesFromTemplate(content);

    entries.push({
      taskId: ref.taskId,
      title,
      services,
      content,
    });
  }

  return entries;
}
import type { ExtensionAPI } from "@gsd/pi-coding-agent";
import { Type } from "@sinclair/typebox";

export function registerSimilarTaskTool(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "gsd2_similar_task_search",
    label: "Search Similar Tasks",
    description: "Find similar tasks by reference or service overlap",
    parameters: Type.Object({
      text: Type.Optional(Type.String({ description: "Text to scan for task references" })),
      services: Type.Optional(Type.Array(Type.String({ description: "Services to match against" }))),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      let context = "";

      if (params.text) {
        const entries = resolveReferencedTasks(ctx.cwd, params.text);
        context = buildSimilarTaskContext(entries);
      }

      if (params.services && params.services.length > 0) {
        const similar = findSimilarTasksByService(ctx.cwd, params.services);
        for (const task of similar) {
          context += `\n### ${task.taskId}: ${task.title}\n${task.content}\n---\n`;
        }
      }

      if (!context) {
        return {
          content: [{ type: "text", text: "No similar tasks found." }],
        details: {},
        };
      }

      return {
        content: [{ type: "text", text: context.trim() }],
        details: {},
      };
    },
  });
}

export function registerSimilarTaskAutoLoad(pi: ExtensionAPI): void {
  pi.on("before_agent_start", async (event) => {
    if (event?.prompt) {
      const refs = detectTaskReferences(event.prompt);
      if (refs.length > 0) {
        const entries = resolveReferencedTasks(process.cwd(), event.prompt);
        const context = buildSimilarTaskContext(entries);
        if (context) {
          event.prompt += context;
        }
      }
    }
  });
}
