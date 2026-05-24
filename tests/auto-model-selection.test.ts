import { describe, it } from "node:test";
import assert from "node:assert";
import { registerAutoModelSelection } from "../src/modules/auto-model-selection.js";

describe("registerAutoModelSelection", () => {
  it("registers before_model_select hook", () => {
    const events: string[] = [];
    const mockPi = {
      on: (event: string) => { events.push(event); },
    };
    registerAutoModelSelection(mockPi as any);
    assert.ok(events.includes("before_model_select"));
  });

  it("returns claude-sonnet-4 when available in eligibleModels", async () => {
    const handlers: Record<string, (event: unknown) => unknown> = {};
    const mockPi = {
      on: (event: string, handler: (event: unknown) => unknown) => {
        handlers[event] = handler;
      },
    };
    registerAutoModelSelection(mockPi as any);

    const handler = handlers["before_model_select"]!;
    assert.ok(handler, "before_model_select handler registered");

    const result = await handler({
      eligibleModels: [
        "claude-sonnet-4-20250514",
        "gemini-2.5-pro",
        "gpt-4.1",
      ],
    }) as { modelId: string } | undefined;

    assert.ok(result);
    assert.strictEqual(result.modelId, "claude-sonnet-4-20250514");
  });

  it("falls back to gemini when claude not available", async () => {
    const handlers: Record<string, (event: unknown) => unknown> = {};
    const mockPi = {
      on: (event: string, handler: (event: unknown) => unknown) => {
        handlers[event] = handler;
      },
    };
    registerAutoModelSelection(mockPi as any);

    const handler = handlers["before_model_select"]!;
    const result = await handler({
      eligibleModels: ["gemini-2.5-pro", "gpt-4.1"],
    }) as { modelId: string } | undefined;

    assert.ok(result);
    assert.strictEqual(result.modelId, "gemini-2.5-pro");
  });

  it("falls back to gpt when claude and gemini not available", async () => {
    const handlers: Record<string, (event: unknown) => unknown> = {};
    const mockPi = {
      on: (event: string, handler: (event: unknown) => unknown) => {
        handlers[event] = handler;
      },
    };
    registerAutoModelSelection(mockPi as any);

    const handler = handlers["before_model_select"]!;
    const result = await handler({
      eligibleModels: ["gpt-4.1"],
    }) as { modelId: string } | undefined;

    assert.ok(result);
    assert.strictEqual(result.modelId, "gpt-4.1");
  });

  it("returns undefined when no fallback model matches", async () => {
    const handlers: Record<string, (event: unknown) => unknown> = {};
    const mockPi = {
      on: (event: string, handler: (event: unknown) => unknown) => {
        handlers[event] = handler;
      },
    };
    registerAutoModelSelection(mockPi as any);

    const handler = handlers["before_model_select"]!;
    const result = await handler({
      eligibleModels: ["some-other-model"],
    });

    assert.strictEqual(result, undefined);
  });

  it("returns undefined when event is null/undefined", async () => {
    const handlers: Record<string, (event: unknown) => unknown> = {};
    const mockPi = {
      on: (event: string, handler: (event: unknown) => unknown) => {
        handlers[event] = handler;
      },
    };
    registerAutoModelSelection(mockPi as any);

    const handler = handlers["before_model_select"]!;
    const result = await handler(null);
    assert.strictEqual(result, undefined);
  });

  it("returns undefined when eligibleModels is empty", async () => {
    const handlers: Record<string, (event: unknown) => unknown> = {};
    const mockPi = {
      on: (event: string, handler: (event: unknown) => unknown) => {
        handlers[event] = handler;
      },
    };
    registerAutoModelSelection(mockPi as any);

    const handler = handlers["before_model_select"]!;
    const result = await handler({ eligibleModels: [] });
    assert.strictEqual(result, undefined);
  });
});
