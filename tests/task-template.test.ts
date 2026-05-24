import { describe, it } from "node:test";
import assert from "node:assert";
import { generateTaskTemplateContent } from "../src/modules/task-template.js";

describe("generateTaskTemplateContent", () => {
  it("generates template with minimal info", () => {
    const info = {
      taskId: "T01",
      title: "Implement login API",
      description: "Create REST endpoint for user login",
      milestoneId: "M001",
      sliceId: "S01",
    };

    const content = generateTaskTemplateContent(info);

    assert.ok(content.includes("# T01: Implement login API"));
    assert.ok(content.includes("**Milestone:** M001"));
    assert.ok(content.includes("**Slice:** S01"));
    assert.ok(content.includes("## Description"));
    assert.ok(content.includes("Create REST endpoint for user login"));
    assert.ok(content.includes("## Verification"));
  });

  it("includes estimate when provided", () => {
    const info = {
      taskId: "T02",
      title: "Add tests",
      description: "Write unit tests",
      milestoneId: "M001",
      sliceId: "S02",
      estimate: "2h",
    };

    const content = generateTaskTemplateContent(info);
    assert.ok(content.includes("**Estimate:** 2h"));
  });

  it("includes services section for microservices", () => {
    const info = {
      taskId: "T03",
      title: "Update auth service",
      description: "Refactor auth",
      milestoneId: "M002",
      sliceId: "S01",
      services: ["auth-service", "api-gateway"],
    };

    const content = generateTaskTemplateContent(info);
    assert.ok(content.includes("## Affected Services"));
    assert.ok(content.includes("- auth-service"));
    assert.ok(content.includes("- api-gateway"));
  });

  it("includes inputs and expected output sections", () => {
    const info = {
      taskId: "T04",
      title: "Build dashboard",
      description: "Create admin dashboard",
      milestoneId: "M003",
      sliceId: "S01",
      inputs: ["design.fig", "api-spec.yaml"],
      expectedOutput: ["dashboard.html", "dashboard.css"],
    };

    const content = generateTaskTemplateContent(info);
    assert.ok(content.includes("## Inputs"));
    assert.ok(content.includes("- `design.fig`"));
    assert.ok(content.includes("## Expected Output"));
    assert.ok(content.includes("- `dashboard.html`"));
    assert.ok(content.includes("- `dashboard.css`"));
  });

  it("includes dynamic verification items based on inputs", () => {
    const info = {
      taskId: "T05",
      title: "Test task",
      description: "Description",
      milestoneId: "M001",
      sliceId: "S01",
      inputs: ["file.txt"],
      expectedOutput: ["out.txt"],
    };

    const content = generateTaskTemplateContent(info);
    assert.ok(content.includes("- [ ] Input dependencies verified"));
    assert.ok(content.includes("- [ ] Expected outputs confirmed"));
  });

  it("omits optional sections when data not provided", () => {
    const info = {
      taskId: "T06",
      title: "Simple task",
      description: "Simple description",
      milestoneId: "M001",
      sliceId: "S01",
    };

    const content = generateTaskTemplateContent(info);
    assert.ok(!content.includes("## Affected Services"));
    assert.ok(!content.includes("## Inputs"));
    assert.ok(!content.includes("## Expected Output"));
    assert.ok(!content.includes("**Estimate:**"));
  });
});
