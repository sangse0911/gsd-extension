import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initWsysFeature } from "../src/modules/wsys-feature-init.js";

describe("initWsysFeature", () => {
  it("creates feature root with required files", (t) => {
    const base = join(tmpdir(), `gsd-wsys-init-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const result = initWsysFeature(base, "WSYS-aaa", "Test Feature");

    assert.ok(existsSync(result.featureRoot), "feature root should exist");
    assert.ok(existsSync(join(result.featureRoot, "FEATURE.md")), "FEATURE.md should exist");
    assert.ok(existsSync(join(result.featureRoot, "PROJECT.md")), "PROJECT.md should exist");
    assert.ok(existsSync(join(result.featureRoot, "DECISIONS.md")), "DECISIONS.md should exist");
    assert.ok(existsSync(join(result.featureRoot, "STATE.md")), "STATE.md should exist");
    assert.ok(existsSync(join(result.featureRoot, "QUEUE.md")), "QUEUE.md should exist");
    assert.strictEqual(result.featureId, "WSYS-aaa");
    assert.strictEqual(result.created, true);
  });

  it("returns created=false if feature already exists", (t) => {
    const base = join(tmpdir(), `gsd-wsys-init-2-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const first = initWsysFeature(base, "WSYS-bbb", "Test Feature");
    assert.strictEqual(first.created, true);

    const second = initWsysFeature(base, "WSYS-bbb", "Test Feature");
    assert.strictEqual(second.created, false);
  });

  it("FEATURE.md contains feature metadata", (t) => {
    const base = join(tmpdir(), `gsd-wsys-init-3-${Date.now()}`);
    t.after(() => { rmSync(base, { recursive: true, force: true }); });

    const result = initWsysFeature(base, "WSYS-ccc", "Login Feature");

    const featureContent = readFileSync(join(result.featureRoot, "FEATURE.md"), "utf-8");
    assert.ok(featureContent.includes("# Feature: Login Feature"), "should have feature title");
    assert.ok(featureContent.includes("WSYS-ccc"), "should have feature ID");
  });
});
