import { describe, it } from "node:test";
import assert from "node:assert";
import { rmSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  loadTaskTemplateById,
  findSimilarTasksByService,
  resolveReferencedTasks,
} from "../src/modules/similar-task.js";

function setupTaskDir(
  basePath: string,
  taskId: string,
  content: string,
): string {
  const taskDir = join(basePath, "WSYS", `WSYS-${taskId}`);
  mkdirSync(taskDir, { recursive: true });
  writeFileSync(join(taskDir, `${taskId}-TEMPLATE.md`), content, "utf-8");
  return taskDir;
}

describe("loadTaskTemplateById", () => {
  it("returns template content when template exists", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    const content = "# T01: Test Task\n\n## Description\n\nTask body";
    try {
      setupTaskDir(basePath, "T01", content);
      const loaded = loadTaskTemplateById(basePath, "T01");
      assert.strictEqual(loaded, content);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns null when template does not exist", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    mkdirSync(join(basePath, "WSYS", "WSYS-T02"), { recursive: true });
    try {
      const loaded = loadTaskTemplateById(basePath, "T02");
      assert.strictEqual(loaded, null);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns null when task directory does not exist", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const loaded = loadTaskTemplateById(basePath, "T99");
      assert.strictEqual(loaded, null);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("uses microservices_doc_root from prefs", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    const customRoot = join(basePath, "custom", "tasks");
    const taskDir = join(customRoot, "WSYS-T01");
    mkdirSync(taskDir, { recursive: true });
    const content = "# T01: Custom Path Task";
    writeFileSync(join(taskDir, "T01-TEMPLATE.md"), content, "utf-8");
    try {
      const loaded = loadTaskTemplateById(basePath, "T01", {
        microservices_doc_root: customRoot,
      });
      assert.strictEqual(loaded, content);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });
});

describe("findSimilarTasksByService", () => {
  it("returns empty array when no services provided", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const tasks = findSimilarTasksByService(basePath, []);
      assert.strictEqual(tasks.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns empty array when WSYS root does not exist", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const tasks = findSimilarTasksByService(basePath, ["auth"]);
      assert.strictEqual(tasks.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("finds tasks with matching services", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const templateContent = `# T01: Auth API\n\n## Affected Services\n\n- auth-service\n- user-api\n\n## Description\n\nAuth related task`;
      setupTaskDir(basePath, "T01", templateContent);

      const tasks = findSimilarTasksByService(basePath, ["auth-service"]);
      assert.strictEqual(tasks.length, 1);
      assert.strictEqual(tasks[0].taskId, "T01");
      assert.strictEqual(tasks[0].title, "Auth API");
      assert.deepStrictEqual(tasks[0].services, ["auth-service", "user-api"]);
      assert.strictEqual(tasks[0].content, templateContent);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns empty when no service overlap", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      setupTaskDir(basePath, "T01", `# T01: Auth Task\n\n## Affected Services\n\n- auth-service\n\n## Description`);
      const tasks = findSimilarTasksByService(basePath, ["payment-service"]);
      assert.strictEqual(tasks.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("matches case-insensitively", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      setupTaskDir(basePath, "T01", `# T01: Task\n\n## Affected Services\n\n- Auth-Service\n\n## Description`);
      const tasks = findSimilarTasksByService(basePath, ["auth-service"]);
      assert.strictEqual(tasks.length, 1);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("skips entries without template files", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      mkdirSync(join(basePath, "WSYS", "WSYS-T01"), { recursive: true });
      // No template file created
      const tasks = findSimilarTasksByService(basePath, ["auth"]);
      assert.strictEqual(tasks.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("skips non-WSYS directory entries", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      mkdirSync(join(basePath, "WSYS", "other-dir"), { recursive: true });
      writeFileSync(join(basePath, "WSYS", "other-dir", "-TEMPLATE.md"), "content", "utf-8");
      const tasks = findSimilarTasksByService(basePath, ["auth"]);
      assert.strictEqual(tasks.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("uses title from template markdown header", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      setupTaskDir(basePath, "T01", `# T01: My Custom Title\n\n## Affected Services\n\n- svc\n\n## Description`);
      const tasks = findSimilarTasksByService(basePath, ["svc"]);
      assert.strictEqual(tasks[0].title, "My Custom Title");
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });
});

describe("resolveReferencedTasks", () => {
  it("returns empty when text has no references", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const entries = resolveReferencedTasks(basePath, "No references here");
      assert.strictEqual(entries.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns empty when referenced task template does not exist", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      const entries = resolveReferencedTasks(basePath, "Use WSYS-T01");
      assert.strictEqual(entries.length, 0);
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("returns entries for referenced tasks that exist", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      setupTaskDir(basePath, "T01", `# T01: Ref Task\n\n## Affected Services\n\n- svc\n\n## Description\n\nBody text`);
      const entries = resolveReferencedTasks(basePath, "See WSYS-T01 for reference");
      assert.strictEqual(entries.length, 1);
      assert.strictEqual(entries[0].taskId, "T01");
      assert.strictEqual(entries[0].title, "Ref Task");
      assert.deepStrictEqual(entries[0].services, ["svc"]);
      assert.ok(entries[0].content.includes("Body text"));
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("handles multiple references, skipping missing ones", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    try {
      setupTaskDir(basePath, "T01", "# T01: Exists\n\n## Description");
      // T02 does not exist
      const entries = resolveReferencedTasks(basePath, "WSYS-T01 and WSYS-T02");
      assert.strictEqual(entries.length, 1);
      assert.strictEqual(entries[0].taskId, "T01");
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });

  it("works with microservices_doc_root prefs", () => {
    const basePath = join(tmpdir(), `gsd-test-similar-${Date.now()}`);
    mkdirSync(basePath, { recursive: true });
    const customRoot = join(basePath, "custom");
    const taskDir = join(customRoot, "WSYS-T05");
    mkdirSync(taskDir, { recursive: true });
    writeFileSync(join(taskDir, "T05-TEMPLATE.md"), "# T05: Custom\n\n## Description", "utf-8");
    try {
      const entries = resolveReferencedTasks(basePath, "WSYS-T05", {
        microservices_doc_root: customRoot,
      });
      assert.strictEqual(entries.length, 1);
      assert.strictEqual(entries[0].taskId, "T05");
    } finally {
      rmSync(basePath, { recursive: true, force: true });
    }
  });
});
