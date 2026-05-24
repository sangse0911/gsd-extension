import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import {
  confirmBrainstorm,
  getRejectCount,
  needsFallbackToDiscuss,
  resetConfirmState,
} from "../src/modules/confirm-milestone.js";
import type { ConfirmResult } from "../src/shared/brainstorm-types.js";

describe("confirmBrainstorm", () => {
  beforeEach(() => {
    resetConfirmState();
  });

  it("returns approved result when confirmed", () => {
    const result = confirmBrainstorm("M001", true);

    assert.strictEqual(result.approved, true);
    assert.strictEqual(result.needsDiscussion, false);
    assert.strictEqual(result.rejectCount, 0);
  });

  it("increments reject count when denied", () => {
    const result1 = confirmBrainstorm("M002", false);
    assert.strictEqual(result1.rejectCount, 1);
    assert.strictEqual(result1.needsDiscussion, true);

    const result2 = confirmBrainstorm("M002", false);
    assert.strictEqual(result2.rejectCount, 2);
  });

  it("triggers fallback after 3 rejections", () => {
    confirmBrainstorm("M003", false);
    confirmBrainstorm("M003", false);
    const result = confirmBrainstorm("M003", false);

    assert.strictEqual(result.rejectCount, 3);
    assert.strictEqual(result.needsDiscussion, true);
  });

  it("resets reject count on approval", () => {
    confirmBrainstorm("M004", false);
    confirmBrainstorm("M004", false);
    const result = confirmBrainstorm("M004", true);

    assert.strictEqual(result.rejectCount, 0);
    assert.strictEqual(result.approved, true);
  });
});

describe("getRejectCount", () => {
  beforeEach(() => {
    resetConfirmState();
  });

  it("returns 0 for unknown milestone", () => {
    assert.strictEqual(getRejectCount("M999"), 0);
  });

  it("returns correct count after rejections", () => {
    confirmBrainstorm("M004", false);
    confirmBrainstorm("M004", false);

    assert.strictEqual(getRejectCount("M004"), 2);
  });
});

describe("needsFallbackToDiscuss", () => {
  beforeEach(() => {
    resetConfirmState();
  });

  it("returns false when reject count < 3", () => {
    confirmBrainstorm("M005", false);
    confirmBrainstorm("M005", false);

    assert.strictEqual(needsFallbackToDiscuss("M005"), false);
  });

  it("returns true when reject count >= 3", () => {
    confirmBrainstorm("M006", false);
    confirmBrainstorm("M006", false);
    confirmBrainstorm("M006", false);

    assert.strictEqual(needsFallbackToDiscuss("M006"), true);
  });
});
