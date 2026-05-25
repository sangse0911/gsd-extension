import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { WsysFeatureQueueEntry } from "../shared/types.js";

export type FeatureQueueEntry = WsysFeatureQueueEntry;

export interface FeatureQueue {
  entries: FeatureQueueEntry[];
}

const QUEUE_FILE = "FEATURE-QUEUE.md";

const VALID_STATUSES: Set<FeatureQueueEntry["status"]> = new Set([
  "queued",
  "running",
  "done",
  "failed",
  "conflict",
]);

function isValidStatus(status: string): status is FeatureQueueEntry["status"] {
  return VALID_STATUSES.has(status as FeatureQueueEntry["status"]);
}

function parseQueue(content: string): FeatureQueue {
  const entries: FeatureQueueEntry[] = [];
  const lines = content.split("\n");

  for (const line of lines) {
    const match = line.match(/^\|\s*(WSYS-\S+)\s*\|\s*(.+?)\s*\|\s*(\w+)\s*\|\s*(.+?)\s*\|$/);
    if (match && isValidStatus(match[3])) {
      entries.push({
        featureId: match[1],
        featureName: match[2],
        status: match[3] as FeatureQueueEntry["status"],
        addedAt: match[4],
      });
    }
  }

  return { entries };
}

function serializeQueue(queue: FeatureQueue): string {
  const lines = [
    "# Feature Queue",
    "",
    "| Feature ID | Name | Status | Added |",
    "|---|---|---|---|",
  ];

  for (const entry of queue.entries) {
    lines.push(`| ${entry.featureId} | ${entry.featureName} | ${entry.status} | ${entry.addedAt} |`);
  }

  lines.push("");
  return lines.join("\n");
}

function ensureGsdDir(gsdDir: string): void {
  if (!existsSync(gsdDir)) {
    mkdirSync(gsdDir, { recursive: true });
  }
}

const LOCK_TIMEOUT_MS = 5000;
const LOCK_RETRY_MS = 100;

export function withFileLock<T>(lockPath: string, fn: () => T): T {
  ensureGsdDir(lockPath.replace(/[^/]+$/, ""));
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  while (true) {
    try {
      writeFileSync(lockPath, String(process.pid), { flag: "wx" });
      break; // acquired atomically
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      if (Date.now() > deadline) {
        throw new Error(`Lock timeout: ${lockPath} held for >${LOCK_TIMEOUT_MS}ms`);
      }
      const until = Date.now() + LOCK_RETRY_MS;
      while (Date.now() < until) { /* spin */ }
    }
  }
  try {
    return fn();
  } finally {
    try { rmSync(lockPath); } catch { /* already gone */ }
  }
}

export function loadFeatureQueue(gsdDir: string): FeatureQueue {
  const queuePath = join(gsdDir, QUEUE_FILE);
  if (!existsSync(queuePath)) {
    return { entries: [] };
  }
  const content = readFileSync(queuePath, "utf-8");
  return parseQueue(content);
}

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

export function getNextFeatureFromQueue(gsdDir: string): FeatureQueueEntry | null {
  const queue = loadFeatureQueue(gsdDir);
  return (
    queue.entries.find(e => e.status === "running") ??
    queue.entries.find(e => e.status === "queued") ??
    null
  );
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
