// packages/gsd-2-extensions/src/shared/types.ts

/** Common interface for WSYS task preferences */
export interface WsysPrefs {
  microservices_doc_root?: string;
  microservices_mode?: boolean;
}

/** Task template metadata */
export interface TaskTemplateInfo {
  taskId: string;
  title: string;
  description: string;
  milestoneId: string;
  sliceId: string;
  estimate?: string;
  services?: string[];
  inputs?: string[];
  expectedOutput?: string[];
}

/** Detected reference to a prior task */
export interface DetectedReference {
  taskId: string;
  confidence: "high" | "medium";
  matchType: "explicit-wsys" | "implicit-task";
}

/** Loaded similar task with full metadata */
export interface SimilarTask {
  taskId: string;
  templatePath: string;
  title: string;
  services: string[];
  content: string;
}

/** Context entry for building similar-task blocks */
export interface SimilarTaskContextEntry {
  taskId: string;
  title: string;
  services: string[];
  content: string;
}

/** WSYS task directory creation result */
export interface WsysTaskResult {
  taskId: string;
  dirPath: string;
  templatePath: string;
  created: boolean;
}

/** WSYS feature metadata */
export interface WsysFeatureInfo {
  featureId: string;
  featureName: string;
  featureRoot: string;
  status: "queued" | "running" | "done" | "failed" | "conflict";
}

/** WSYS feature initialization result */
export interface WsysFeatureInitResult {
  featureRoot: string;
  featureId: string;
  created: boolean;
}

/** WSYS feature queue entry */
export interface WsysFeatureQueueEntry {
  featureId: string;
  featureName: string;
  status: "queued" | "running" | "done" | "failed" | "conflict";
  addedAt: string;
}
