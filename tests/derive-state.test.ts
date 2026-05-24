import { describe, it } from "node:test";
import assert from "node:assert";
import { registerDeriveState } from "../src/modules/derive-state.js";

describe("registerDeriveState", () => {
  it("registers gsd2_derive_state tool", () => {
    const registeredTools: string[] = [];
    const mockPi = {
      registerTool: (def: { name: string }) => {
        registeredTools.push(def.name);
      },
    };
    registerDeriveState(mockPi as any);
    assert.ok(registeredTools.includes("gsd2_derive_state"));
  });
});

describe("gsd2_derive_state tool execution", () => {
  it("returns derived state with ctx.cwd when basePath not provided", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerDeriveState(mockPi as any);

    const result = await toolDefs["gsd2_derive_state"]!.execute(
      "call-1",
      {},
      undefined as any,
      undefined as any,
      { cwd: "/my/project" },
    );

    const text = result.content[0].text;
    assert.ok(text.includes("/my/project"));
    assert.ok(text.includes("derivedAt"));
  });

  it("uses provided basePath over ctx.cwd", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerDeriveState(mockPi as any);

    const result = await toolDefs["gsd2_derive_state"]!.execute(
      "call-1",
      { basePath: "/custom/path" },
      undefined as any,
      undefined as any,
      { cwd: "/default/path" },
    );

    const text = result.content[0].text;
    assert.ok(text.includes("/custom/path"));
    assert.ok(!text.includes("/default/path"));
  });

  it("includes derivedAt timestamp in output", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerDeriveState(mockPi as any);

    const before = new Date();
    const result = await toolDefs["gsd2_derive_state"]!.execute(
      "call-1",
      {},
      undefined as any,
      undefined as any,
      { cwd: "/tmp" },
    );
    const after = new Date();

    const text = result.content[0].text;
    const jsonMatch = text.match(/\{.*\}/s);
    assert.ok(jsonMatch, "Should contain JSON payload");
    const state = JSON.parse(jsonMatch[0]);
    assert.ok(state.derivedAt);
    const derivedDate = new Date(state.derivedAt as string);
    assert.ok(derivedDate >= before && derivedDate <= after);
  });
});
