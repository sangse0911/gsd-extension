import { describe, it } from "node:test";
import assert from "node:assert";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerParkMilestone } from "../src/modules/park-milestone.js";

type ToolExecute = (id: string, params: any, signal: any, onUpdate: any, ctx: any) => Promise<{ content: { type: string; text: string }[] }>;

function makeTools(basePath: string): Record<string, ToolExecute> {
  const toolDefs: Record<string, ToolExecute> = {};
  const mockPi = {
    registerTool: (def: { name: string; execute: ToolExecute }) => {
      toolDefs[def.name] = def.execute;
    },
  };
  registerParkMilestone(mockPi as any);

  const wrapped: Record<string, ToolExecute> = {};
  for (const [name, fn] of Object.entries(toolDefs)) {
    wrapped[name] = (id, params, signal, onUpdate, _ctx) =>
      fn(id, params, signal, onUpdate, { cwd: basePath });
  }
  return wrapped;
}

describe("registerParkMilestone", () => {
  it("registers three tools", () => {
    const registeredTools: string[] = [];
    const mockPi = { registerTool: (def: { name: string }) => { registeredTools.push(def.name); } };
    registerParkMilestone(mockPi as any);
    assert.ok(registeredTools.includes("gsd2_park_milestone"));
    assert.ok(registeredTools.includes("gsd2_unpark_milestone"));
    assert.ok(registeredTools.includes("gsd2_list_parked_milestones"));
  });
});

describe("gsd2_park_milestone", () => {
  it("parks a milestone and returns success message", async (t) => {
    const base = join(tmpdir(), `park-test-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    const result = await tools["gsd2_park_milestone"]!("c1", { milestoneId: "M001", reason: "waiting for API" }, null, null, null);

    assert.ok(result.content[0].text.includes("M001"));
    assert.ok(result.content[0].text.includes("waiting for API"));
  });

  it("persists across separate tool instances (file-based)", async (t) => {
    const base = join(tmpdir(), `park-persist-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const tools1 = makeTools(base);
    await tools1["gsd2_park_milestone"]!("c1", { milestoneId: "M002", reason: "blocked" }, null, null, null);

    const tools2 = makeTools(base);
    const result = await tools2["gsd2_list_parked_milestones"]!("c2", {}, null, null, null);

    assert.ok(result.content[0].text.includes("M002"), "park persists in file");
  });
});

describe("gsd2_unpark_milestone", () => {
  it("unparks a parked milestone and returns reason", async (t) => {
    const base = join(tmpdir(), `unpark-test-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    await tools["gsd2_park_milestone"]!("c1", { milestoneId: "M001", reason: "blocked" }, null, null, null);
    const result = await tools["gsd2_unpark_milestone"]!("c2", { milestoneId: "M001" }, null, null, null);

    assert.ok(result.content[0].text.includes("M001"));
    assert.ok(result.content[0].text.includes("resumed"));
    assert.ok(result.content[0].text.includes("blocked"));
  });

  it("returns 'not parked' for unknown milestone", async (t) => {
    const base = join(tmpdir(), `unpark-miss-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    const result = await tools["gsd2_unpark_milestone"]!("c1", { milestoneId: "never-parked" }, null, null, null);

    assert.ok(result.content[0].text.includes("never-parked"));
    assert.ok(result.content[0].text.includes("not parked"));
  });
});

describe("gsd2_list_parked_milestones", () => {
  it("returns 'No parked milestones' when none exist", async (t) => {
    const base = join(tmpdir(), `list-empty-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    const result = await tools["gsd2_list_parked_milestones"]!("c1", {}, null, null, null);

    assert.ok(result.content[0].text.includes("No parked milestones"));
  });

  it("lists all parked milestones with details", async (t) => {
    const base = join(tmpdir(), `list-full-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });
    const tools = makeTools(base);

    await tools["gsd2_park_milestone"]!("c1", { milestoneId: "M001", reason: "reason one" }, null, null, null);
    await tools["gsd2_park_milestone"]!("c2", { milestoneId: "M002", reason: "reason two" }, null, null, null);

    const result = await tools["gsd2_list_parked_milestones"]!("c3", {}, null, null, null);
    const text = result.content[0].text;

    assert.ok(text.includes("## Parked Milestones"));
    assert.ok(text.includes("**M001**"));
    assert.ok(text.includes("reason one"));
    assert.ok(text.includes("**M002**"));
    assert.ok(text.includes("reason two"));
  });
});
