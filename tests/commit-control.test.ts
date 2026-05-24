import { describe, it } from "node:test";
import assert from "node:assert";
import {
  suppressCommitsForUnit,
  isCommitSuppressed,
} from "../src/modules/commit-control.js";

import { registerCommitControl } from "../src/modules/commit-control.js";

describe("suppressCommitsForUnit", () => {
  it("adds unit ID to suppressed set", () => {
    assert.strictEqual(isCommitSuppressed("unit-test-1"), false);
    suppressCommitsForUnit("unit-test-1");
    assert.strictEqual(isCommitSuppressed("unit-test-1"), true);
  });

  it("does not affect other unit IDs", () => {
    suppressCommitsForUnit("unit-A");
    assert.strictEqual(isCommitSuppressed("unit-A"), true);
    assert.strictEqual(isCommitSuppressed("unit-B"), false);
  });
});

describe("isCommitSuppressed", () => {
  it("returns false for unknown unit", () => {
    assert.strictEqual(isCommitSuppressed("nonexistent"), false);
  });

  it("returns true for suppressed unit", () => {
    suppressCommitsForUnit("unit-C");
    assert.strictEqual(isCommitSuppressed("unit-C"), true);
  });

  it("returns false for empty string", () => {
    assert.strictEqual(isCommitSuppressed(""), false);
  });
});

describe("registerCommitControl", () => {
  it("registers unit_start, unit_end, before_commit hooks", () => {
    const events: string[] = [];
    const mockPi = {
      on: (event: string) => { events.push(event); },
    };
    registerCommitControl(mockPi as any);
    assert.ok(events.includes("unit_start"));
    assert.ok(events.includes("unit_end"));
    assert.ok(events.includes("before_commit"));
  });

  it("cancels commit when current unit is suppressed", async () => {
    const handlers = new Map<string, (event: unknown) => Promise<unknown>>();
    const mockPi = {
      on: (event: string, handler: (event: unknown) => Promise<unknown>) => {
        handlers.set(event, handler);
      },
    };

    registerCommitControl(mockPi as any);

    suppressCommitsForUnit("unit-X");

    const unitStartHandler = handlers.get("unit_start")!;
    assert.ok(unitStartHandler, "unit_start handler registered");

    await unitStartHandler({ unitId: "unit-X" });

    const beforeCommitHandler = handlers.get("before_commit")!;
    assert.ok(beforeCommitHandler, "before_commit handler registered");

    const result = await beforeCommitHandler(undefined) as { cancel: boolean; reason: string } | undefined;
    assert.ok(result);
    assert.strictEqual(result.cancel, true);
    assert.ok(result.reason.includes("unit-X"));
  });

  it("does not cancel commit when unit is not suppressed", async () => {
    const handlers = new Map<string, (event: unknown) => Promise<unknown>>();
    const mockPi = {
      on: (event: string, handler: (event: unknown) => Promise<unknown>) => {
        handlers.set(event, handler);
      },
    };

    registerCommitControl(mockPi as any);

    const unitStartHandler = handlers.get("unit_start")!;
    await unitStartHandler({ unitId: "unit-Y" });

    const beforeCommitHandler = handlers.get("before_commit")!;
    const result = await beforeCommitHandler(undefined);
    assert.strictEqual(result, undefined);
  });

  it("does not cancel commit when no unit is active", async () => {
    const handlers = new Map<string, (event: unknown) => Promise<unknown>>();
    const mockPi = {
      on: (event: string, handler: (event: unknown) => Promise<unknown>) => {
        handlers.set(event, handler);
      },
    };

    registerCommitControl(mockPi as any);

    const beforeCommitHandler = handlers.get("before_commit")!;
    const result = await beforeCommitHandler(undefined);
    assert.strictEqual(result, undefined);
  });

  it("clears current unit on unit_end", async () => {
    const handlers = new Map<string, (event: unknown) => Promise<unknown>>();
    const mockPi = {
      on: (event: string, handler: (event: unknown) => Promise<unknown>) => {
        handlers.set(event, handler);
      },
    };

    registerCommitControl(mockPi as any);

    suppressCommitsForUnit("unit-Z");

    const unitStartHandler = handlers.get("unit_start")!;
    await unitStartHandler({ unitId: "unit-Z" });

    const unitEndHandler = handlers.get("unit_end")!;
    await unitEndHandler(undefined);

    const beforeCommitHandler = handlers.get("before_commit")!;
    const result = await beforeCommitHandler(undefined);
    assert.strictEqual(result, undefined);
  });
});
