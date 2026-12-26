import { describe, expect, it, vi } from "vitest";

import { failureReport, reportFailure } from "./report-main-failure.mjs";

const environment = {
  GITHUB_REF: "refs/heads/main",
  GITHUB_EVENT_NAME: "push",
  JOB_STATUS: "failure",
  GITHUB_WORKFLOW_REF: "jclaw-labs/stagecraft/.github/workflows/ci.yml@refs/heads/main",
  GITHUB_JOB: "security-audit",
  GITHUB_SERVER_URL: "https://github.com",
  GITHUB_REPOSITORY: "jclaw-labs/stagecraft",
  GITHUB_RUN_ID: "123",
  GITHUB_RUN_ATTEMPT: "2",
  GITHUB_WORKSPACE: "/workspace",
  RUNNER_TEMP: "/tmp/runner",
};

describe("main failure reporting", () => {
  it("turns a failed main job into a stable reporter suite and attempt link", () => {
    expect(failureReport(environment)).toEqual({
      title: "Main checks are failing (ci.yml.security-audit)",
      failures: "FAIL ci.yml.security-audit\n",
      runUrl: "https://github.com/jclaw-labs/stagecraft/actions/runs/123/attempts/2",
    });
    expect(failureReport({ ...environment, GITHUB_EVENT_NAME: "workflow_dispatch" })).not.toBeNull();
  });

  it.each([
    { GITHUB_EVENT_NAME: "pull_request" },
    { GITHUB_REF: "refs/heads/feature" },
    { GITHUB_REF: "refs/pull/10/merge" },
    { JOB_STATUS: "success" },
    { JOB_STATUS: "cancelled" },
    { JOB_STATUS: "skipped" },
  ])("does not write or invoke the reporter for %j", (overrides) => {
    const write = vi.fn();
    const run = vi.fn();
    expect(reportFailure({ ...environment, ...overrides }, { write, run })).toBe(0);
    expect(write).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("isolates parallel jobs and workflows into separate continuity histories", () => {
    const reports = [
      environment,
      { ...environment, GITHUB_JOB: "monorepo" },
      { ...environment, GITHUB_WORKFLOW_REF: "owner/repo/.github/workflows/release-musician-site.yml@refs/heads/main" },
    ].map(failureReport);
    expect(new Set(reports.map((report) => report.title)).size).toBe(3);
    expect(new Set(reports.map((report) => report.failures)).size).toBe(3);
  });

  it.each([{ GITHUB_JOB: "" }, { GITHUB_JOB: "job\nFAIL fake" }, { GITHUB_WORKFLOW_REF: "" }])(
    "rejects an invalid suite identity %j",
    (overrides) => expect(() => failureReport({ ...environment, ...overrides })).toThrow("identify the failed suite"),
  );

  it("writes the reporter input and propagates reporter failures", () => {
    const write = vi.fn();
    const run = vi.fn(() => ({ status: 7 }));
    expect(reportFailure(environment, { write, run })).toBe(7);
    expect(write).toHaveBeenCalledWith("/tmp/runner/failures.txt", "FAIL ci.yml.security-audit\n");
    expect(run).toHaveBeenCalledWith("python3", [".claude/skills/steward-task-queue/report-main-failure"], {
      cwd: "/workspace",
      env: {
        ...environment,
        TITLE: "Main checks are failing (ci.yml.security-audit)",
        RUN_URL: "https://github.com/jclaw-labs/stagecraft/actions/runs/123/attempts/2",
      },
      stdio: "inherit",
    });
  });

  it("propagates launch errors and signals instead of claiming successful reporting", () => {
    const write = vi.fn();
    expect(() => reportFailure(environment, { write, run: () => ({ error: new Error("python unavailable") }) }))
      .toThrow("python unavailable");
    expect(reportFailure(environment, { write, run: () => ({ status: null }) })).toBe(1);
    expect(reportFailure(environment, { write, run: () => ({ status: 0 }) })).toBe(0);
  });
});
