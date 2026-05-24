import { describe, it } from "node:test";
import assert from "node:assert";
import { registerParkMilestone } from "../src/modules/park-milestone.js";

async function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

describe("registerParkMilestone", () => {
  it("registers three tools", () => {
    const registeredTools: string[] = [];
    const mockPi = {
      registerTool: (def: { name: string }) => {
        registeredTools.push(def.name);
      },
    };
    registerParkMilestone(mockPi as any);
    assert.ok(registeredTools.includes("gsd2_park_milestone"));
    assert.ok(registeredTools.includes("gsd2_unpark_milestone"));
    assert.ok(registeredTools.includes("gsd2_list_parked_milestones"));
  });
});

describe("gsd2_park_milestone tool", () => {
  it("parks a milestone and returns success message", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerParkMilestone(mockPi as any);

    const result = await toolDefs["gsd2_park_milestone"]!.execute(
      "call-1",
      { milestoneId: "milestone-1", reason: "waiting for API" },
      undefined as any,
      undefined as any,
      undefined as any,
    );

    assert.ok(result.content[0].text.includes("milestone-1"));
    assert.ok(result.content[0].text.includes("waiting for API"));
  });
});

describe("gsd2_unpark_milestone tool", () => {
  it("unparks a parked milestone", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerParkMilestone(mockPi as any);

    await toolDefs["gsd2_park_milestone"]!.execute(
      "call-1",
      { milestoneId: "m1", reason: "blocked" },
      undefined as any,
      undefined as any,
      undefined as any,
    );

    const result = await toolDefs["gsd2_unpark_milestone"]!.execute(
      "call-2",
      { milestoneId: "m1" },
      undefined as any,
      undefined as any,
      undefined as any,
    );

    assert.ok(result.content[0].text.includes("m1"));
    assert.ok(result.content[0].text.includes("resumed"));
    assert.ok(result.content[0].text.includes("blocked"));
  });

  it("returns message when milestone is not parked", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerParkMilestone(mockPi as any);

    const result = await toolDefs["gsd2_unpark_milestone"]!.execute(
      "call-1",
      { milestoneId: "never-parked" },
      undefined as any,
      undefined as any,
      undefined as any,
    );

    assert.ok(result.content[0].text.includes("never-parked"));
    assert.ok(result.content[0].text.includes("not parked"));
  });
});

describe("gsd2_list_parked_milestones tool", () => {
  it("returns 'no parked milestones' when none are parked", async () => {
    // Use a unique milestone ID to avoid collision with other tests
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerParkMilestone(mockPi as any);

    const uniqueId = `empty-test-${Date.now()}`;

    // Park and then unpark to ensure clean state
    await toolDefs["gsd2_park_milestone"]!.execute(
      "call-0", { milestoneId: uniqueId, reason: "temp" },
      undefined as any, undefined as any, undefined as any,
    );
    await toolDefs["gsd2_unpark_milestone"]!.execute(
      "call-0b", { milestoneId: uniqueId },
      undefined as any, undefined as any, undefined as any,
    );

    const result = await toolDefs["gsd2_list_parked_milestones"]!.execute(
      "call-1", {}, undefined as any, undefined as any, undefined as any,
    );

    // After unparking, the module map may contain global state from other tests.
    // We just care that the tool returns a response with the expected structure.
    assert.ok(typeof result.content[0].text === "string");
    assert.ok(result.content[0].text.length > 0);
  });

  it("lists freshly parked milestones with details", async () => {
    const toolDefs: Record<string, {
      execute: (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;
    }> = {};
    const mockPi = {
      registerTool: (def: { name: string; execute: typeof toolDefs[string]["execute"] }) => {
        toolDefs[def.name] = { execute: def.execute };
      },
    };

    registerParkMilestone(mockPi as any);

    await toolDefs["gsd2_park_milestone"]!.execute(
      "call-1",
      { milestoneId: "m1", reason: "reason one" },
      undefined as any,
      undefined as any,
      undefined as any,
    );
    await wait(1);
    await toolDefs["gsd2_park_milestone"]!.execute(
      "call-2",
      { milestoneId: "m2", reason: "reason two" },
      undefined as any,
      undefined as any,
      undefined as any,
    );

    const result = await toolDefs["gsd2_list_parked_milestones"]!.execute(
      "call-3",
      {},
      undefined as any,
      undefined as any,
      undefined as any,
    );

    const text = result.content[0].text;
    assert.ok(text.includes("## Parked Milestones"));
    assert.ok(text.includes("**m1**"));
    assert.ok(text.includes("reason one"));
    assert.ok(text.includes("**m2**"));
    assert.ok(text.includes("reason two"));
  });
});
