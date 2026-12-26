import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function failureReport(environment) {
  if (
    environment.GITHUB_REF !== "refs/heads/main" ||
    !["push", "workflow_dispatch"].includes(environment.GITHUB_EVENT_NAME) ||
    environment.JOB_STATUS !== "failure"
  ) {
    return null;
  }

  const workflow = basename((environment.GITHUB_WORKFLOW_REF ?? "").split("@")[0]);
  const job = environment.GITHUB_JOB ?? "";
  if (!/^[\w.-]+$/.test(workflow) || !/^[\w-]+$/.test(job)) {
    throw new Error("A workflow file and job ID are required to identify the failed suite");
  }

  const suite = `${workflow}.${job}`;
  return {
    title: `Main checks are failing (${suite})`,
    failures: `FAIL ${suite}\n`,
    runUrl: `${environment.GITHUB_SERVER_URL}/${environment.GITHUB_REPOSITORY}/actions/runs/${environment.GITHUB_RUN_ID}/attempts/${environment.GITHUB_RUN_ATTEMPT}`,
  };
}

export function reportFailure(environment, { write = writeFileSync, run = spawnSync } = {}) {
  const report = failureReport(environment);
  if (!report) return 0;

  write(join(environment.RUNNER_TEMP, "failures.txt"), report.failures);
  const result = run("python3", [".claude/skills/steward-task-queue/report-main-failure"], {
    cwd: environment.GITHUB_WORKSPACE,
    env: { ...environment, TITLE: report.title, RUN_URL: report.runUrl },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = reportFailure(process.env);
}
