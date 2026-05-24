import { describe, it } from "node:test";
import assert from "node:assert";
import { rmSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  resolveWsysTaskRoot,
  resolveWsysTaskPath,
  ensureWsysTaskDir,
} from "../src/shared/paths.js";

describe("resolveWsysTaskRoot", () => {
  it("returns root WSYS path when docs/WSYS does not exist", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const root = resolveWsysTaskRoot(basePath);
      assert.ok(root.endsWith("WSYS"));
      assert.ok(!root.includes("docs"));
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns docs/WSYS path when docs/WSYS exists", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    const docsWsys = join(basePath, "docs", "WSYS");
    mkdirSync(docsWsys, { recursive: true });
    try {
      const root = resolveWsysTaskRoot(basePath);
      assert.strictEqual(root, docsWsys);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("uses microservices_doc_root when provided", () => {
    const root = resolveWsysTaskRoot("/project", {
      microservices_doc_root: "/custom/docs/path",
    });
    assert.strictEqual(root, "/custom/docs/path");
  });

  it("microservices_doc_root takes priority over docs/WSYS", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    const docsWsys = join(basePath, "docs", "WSYS");
    mkdirSync(docsWsys, { recursive: true });
    try {
      const root = resolveWsysTaskRoot(basePath, {
        microservices_doc_root: "/custom/root",
      });
      assert.strictEqual(root, "/custom/root");
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });
});

describe("resolveWsysTaskPath", () => {
  it("returns WSYS-{taskId} path under root", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const path = resolveWsysTaskPath(basePath, "T01");
      assert.ok(path.endsWith("WSYS/WSYS-T01"));
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("uses microservices_doc_root when prefs provided", () => {
    const path = resolveWsysTaskPath("/project", "T05", {
      microservices_doc_root: "/custom/docs",
    });
    assert.strictEqual(path, "/custom/docs/WSYS-T05");
  });
});

describe("ensureWsysTaskDir", () => {
  it("creates directory and returns path", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const dirPath = ensureWsysTaskDir(basePath, "T99");
      assert.ok(dirPath.endsWith("WSYS/WSYS-T99"));
      assert.ok(existsSync(dirPath));
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("is idempotent - does not error if dir already exists", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const path1 = ensureWsysTaskDir(basePath, "T42");
      const path2 = ensureWsysTaskDir(basePath, "T42");
      assert.strictEqual(path1, path2);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("works with microservices_doc_root prefs", () => {
    const basePath = join(tmpdir(), `gsd-test-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    const customRoot = join(basePath, "custom", "tasks");
    try {
      const dirPath = ensureWsysTaskDir(basePath, "T77", {
        microservices_doc_root: customRoot,
      });
      assert.ok(dirPath.startsWith(customRoot));
      assert.ok(existsSync(dirPath));
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });
});
