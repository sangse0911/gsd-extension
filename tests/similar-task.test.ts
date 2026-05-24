import { describe, it } from "node:test";
import assert from "node:assert";
import {
  detectTaskReferences,
  buildSimilarTaskContext,
} from "../src/modules/similar-task.js";

describe("detectTaskReferences", () => {
  it("detects explicit WSYS-Txx references", () => {
    const refs = detectTaskReferences("Use WSYS-T01 as reference");
    assert.strictEqual(refs.length, 1);
    assert.strictEqual(refs[0].taskId, "T01");
    assert.strictEqual(refs[0].confidence, "high");
    assert.strictEqual(refs[0].matchType, "explicit-wsys");
  });

  it("detects WSYS-Txx-TEMPLATE references", () => {
    const refs = detectTaskReferences("See WSYS-T03-TEMPLATE");
    assert.strictEqual(refs.length, 1);
    assert.strictEqual(refs[0].taskId, "T03");
  });

  it("detects implicit task references", () => {
    const refs = detectTaskReferences("Do it like task T05");
    assert.strictEqual(refs.length, 1);
    assert.strictEqual(refs[0].taskId, "T05");
    assert.strictEqual(refs[0].confidence, "medium");
    assert.strictEqual(refs[0].matchType, "implicit-task");
  });

  it("detects Vietnamese implicit references", () => {
    const refs = detectTaskReferences("làm giống T10");
    assert.strictEqual(refs.length, 1);
    assert.strictEqual(refs[0].taskId, "T10");
  });

  it("detects tương tự references", () => {
    const refs = detectTaskReferences("tương tự T12");
    assert.strictEqual(refs.length, 1);
    assert.strictEqual(refs[0].taskId, "T12");
  });

  it("deduplicates by taskId with explicit taking precedence", () => {
    const refs = detectTaskReferences("WSYS-T01 and task T01");
    assert.strictEqual(refs.length, 1);
    assert.strictEqual(refs[0].taskId, "T01");
    assert.strictEqual(refs[0].confidence, "high");
  });

  it("returns empty array for text with no references", () => {
    const refs = detectTaskReferences("No task references here");
    assert.strictEqual(refs.length, 0);
  });
});

describe("buildSimilarTaskContext", () => {
  it("returns empty string for no entries", () => {
    const context = buildSimilarTaskContext([]);
    assert.strictEqual(context, "");
  });

  it("builds context block with entries", () => {
    const entries = [
      {
        taskId: "T01",
        title: "Login API",
        services: ["auth-service"],
        content: "# T01: Login API\n\nDescription here",
      },
    ];

    const context = buildSimilarTaskContext(entries);
    assert.ok(context.includes("## Related Task Documentation"));
    assert.ok(context.includes("### T01: Login API"));
    assert.ok(context.includes("**Affected Services:** auth-service"));
    assert.ok(context.includes("# T01: Login API"));
  });
});
