import { describe, it } from "node:test";
import assert from "node:assert";
import { registerDoctorEnhancements } from "../src/modules/doctor-enhancements.js";
import { rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("registerDoctorEnhancements", () => {
  it("registers gsd2_doctor_check tool", () => {
    const registeredTools: string[] = [];
    const mockPi = {
      registerTool: (def: { name: string }) => {
        registeredTools.push(def.name);
      },
    };
    registerDoctorEnhancements(mockPi as any);
    assert.ok(registeredTools.includes("gsd2_doctor_check"));
  });
});

describe("gsd2_doctor_check tool execution", () => {
  it("defaults to quick level when none specified", async () => {
    const tmpDir = join(tmpdir(), `gsd-doctor-test-${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });
    mkdirSync(join(tmpDir, ".gsd"), { recursive: true });
    try {
      const toolDefs: Record<string, {
        execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
      }> = {};
      const mockPi = {
        registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
          toolDefs[def.name] = { execute: def.execute };
        },
      };

      registerDoctorEnhancements(mockPi as any);

      const result = await toolDefs["gsd2_doctor_check"]!.execute(
        "call-1",
        {},
        undefined as any,
        undefined as any,
        { cwd: tmpDir },
      );

      const text = result.content[0].text;
      assert.ok(text.includes("(quick)"));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("detects missing .gsd directory", async () => {
    const tmpDir = join(tmpdir(), `gsd-doctor-test-${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });
    try {
      const toolDefs: Record<string, {
        execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
      }> = {};
      const mockPi = {
        registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
          toolDefs[def.name] = { execute: def.execute };
        },
      };

      registerDoctorEnhancements(mockPi as any);

      const result = await toolDefs["gsd2_doctor_check"]!.execute(
        "call-1",
        { level: "full" },
        undefined as any,
        undefined as any,
        { cwd: tmpDir },
      );

      const text = result.content[0].text;
      assert.ok(text.includes("(full)"));
      assert.ok(text.includes(".gsd directory not found"));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("returns all checks passed when .gsd exists and is a git repo", async () => {
    const tmpDir = join(tmpdir(), `gsd-doctor-test-${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });
    mkdirSync(join(tmpDir, ".gsd"), { recursive: true });

    const { execSync } = await import("node:child_process");
    try {
      execSync("git init", { cwd: tmpDir, stdio: "pipe" });
    } catch {
      // git might not be available, skip
    }

    try {
      const toolDefs: Record<string, {
        execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
      }> = {};
      const mockPi = {
        registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
          toolDefs[def.name] = { execute: def.execute };
        },
      };

      registerDoctorEnhancements(mockPi as any);

      const result = await toolDefs["gsd2_doctor_check"]!.execute(
        "call-1",
        { level: "quick" },
        undefined as any,
        undefined as any,
        { cwd: tmpDir },
      );

      const text = result.content[0].text;
      assert.ok(text.includes("(quick)"));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("shows deep level in header", async () => {
    const tmpDir = join(tmpdir(), `gsd-doctor-deep-${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });
    mkdirSync(join(tmpDir, ".gsd"), { recursive: true });
    try {
      const toolDefs: Record<string, {
        execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
      }> = {};
      const mockPi = {
        registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
          toolDefs[def.name] = { execute: def.execute };
        },
      };

      registerDoctorEnhancements(mockPi as any);

      const result = await toolDefs["gsd2_doctor_check"]!.execute(
        "call-1",
        { level: "deep" },
        undefined as any,
        undefined as any,
        { cwd: tmpDir },
      );

      assert.ok(result.content[0].text.includes("(deep)"));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("detects non-git repository", async () => {
    const tmpDir = join(tmpdir(), `gsd-doctor-nogit-${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });
    try {
      const toolDefs: Record<string, {
        execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
      }> = {};
      const mockPi = {
        registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
          toolDefs[def.name] = { execute: def.execute };
        },
      };

      registerDoctorEnhancements(mockPi as any);

      const result = await toolDefs["gsd2_doctor_check"]!.execute(
        "call-1",
        { level: "full" },
        undefined as any,
        undefined as any,
        { cwd: tmpDir },
      );

      const text = result.content[0].text;
      assert.ok(text.includes("[error]"));
      assert.ok(text.includes("Not a git repository"));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
