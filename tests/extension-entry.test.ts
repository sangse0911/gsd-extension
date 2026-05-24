import { describe, it } from "node:test";
import assert from "node:assert";
import extensionFactory from "../src/index.js";

describe("extension entry point", () => {
  it("exports a default function", () => {
    assert.strictEqual(typeof extensionFactory, "function");
  });

  it("calls registerTool when given a mock ExtensionAPI", () => {
    const registeredTools: string[] = [];
    const registeredEvents: string[] = [];

    const mockPi = {
      registerTool: (def: { name: string }) => { registeredTools.push(def.name); },
      registerCommand: () => {},
      on: (event: string) => { registeredEvents.push(event); },
      registerShortcut: () => {},
      registerFlag: () => {},
      registerProvider: () => {},
      registerMessageRenderer: () => {},
      registerBeforeInstall: () => {},
      registerAfterInstall: () => {},
      registerBeforeRemove: () => {},
      registerAfterRemove: () => {},
      sendMessage: () => {},
      sendUserMessage: () => {},
      appendEntry: () => {},
      setSessionName: () => {},
      getSessionName: () => "",
      setLabel: () => {},
      exec: async () => ({ stdout: "", stderr: "", exitCode: 0 }),
      getActiveTools: () => [],
      getAllTools: () => [],
      setActiveTools: () => {},
      setModel: () => {},
      getThinkingLevel: () => "off",
      setThinkingLevel: () => {},
      getFlag: () => undefined,
      getCommands: () => [],
      events: { emit: () => {} },
    };

    extensionFactory(mockPi as any);

    assert.ok(registeredTools.includes("gsd2_task_template"));
    assert.ok(registeredTools.includes("gsd2_similar_task_search"));
    assert.ok(registeredTools.includes("gsd2_wsys_task_create"));
    assert.ok(registeredTools.includes("gsd2_park_milestone"));
    assert.ok(registeredTools.includes("gsd2_derive_state"));
    assert.ok(registeredTools.includes("gsd2_doctor_check"));

    assert.ok(registeredEvents.includes("before_agent_start"));
    assert.ok(registeredEvents.includes("before_model_select"));
    assert.ok(registeredEvents.includes("before_commit"));
  });
});
