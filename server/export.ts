import { createHash } from "node:crypto";
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkId, patterns, variants } from "../shared/contracts.ts";
import type { Variant } from "../shared/contracts.ts";
import type { Run } from "../shared/contracts.ts";
import { adapter } from "./adapter.ts";
import { requireCommand } from "./process.ts";

export function packageId(run: Run) {
  const task = run.attempts.at(-1)?.task;
  const slug = (task?.title ?? run.input.pattern).toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 48).replace(/-$/, "") || run.input.pattern;
  const hash = createHash("sha256").update(task?.patches.tests ?? run.id).digest("hex").slice(0, 8);
  return `pallets__click-${slug}-${hash}`;
}
export async function exportPackage(run: Run, destination: string) {
  const attempt = run.attempts.at(-1);
  const task = attempt?.task;
  if (run.stage !== "validated" || !task || attempt.failure || run.commit !== adapter.commit ||
      run.repository !== adapter.repository || !Object.hasOwn(patterns, run.input.pattern) ||
      (Object.keys(variants) as Variant[]).some((variant) => !attempt.results[variant]?.tests.length || attempt.results[variant]?.error)) {
    throw new Error("Only validated runs can be exported.");
  }
  const id = packageId(run);
  const output = join(destination, id);
  await mkdir(output, { recursive: true });
  await Promise.all(["solution", "tests", "environment"].map((path) => mkdir(join(output, path), { recursive: true })));
  const entries: Record<string, string> = {
    "task.toml": `[metadata]
name = "${id}"
instance_id = "${id}"
task = "swe-feature-implementation"
source_repo = "${run.repository}"
base_commit = "${run.commit}"
license = "BSD-3-Clause"
programming_language = "python"

[environment]
docker_image = ""
network_mode = "no-network"

[agent]
timeout_sec = 3600.0

[verifier]
environment_mode = "shared"
timeout_sec = 3600.0

[rollout_baseline.oracle]
reward = 1.0

[rollout_baseline.nop]
reward = 0.0
`,
    "instruction.md": `# ${task.title}\n\n${task.summary}\n\n${task.requirements.map((r) =>
      `## ${r.id} · ${r.title}\n\n${r.description}`).join("\n\n")}\n`,
    "solution/solve.sh": '#!/bin/sh\nset -eu\ncd /app\ngit apply "$(dirname "$0")/patch.diff"\n',
    "solution/patch.diff": task.patches.reference,
    "tests/test_patch.diff": task.patches.tests,
    "tests/feature_tests.json": JSON.stringify(task.checks.map((check) => checkId(check.name)), null, 2) + "\n",
    "tests/fail_to_pass.json": JSON.stringify(task.checks.filter((check) => check.baseline === "fail").map((check) => checkId(check.name)), null, 2) + "\n",
    "tests/pass_to_pass.json": JSON.stringify(attempt.results.base!.tests.filter((test) => test.suite === "regression" && test.status === "pass").map((test) => test.id), null, 2) + "\n",
    "environment/Dockerfile": await readFile(join(adapter.harness, "Dockerfile"), "utf8") + `
RUN git init && git remote add origin ${adapter.remote} \\
    && git fetch --depth 1 origin ${run.commit} && git checkout --detach FETCH_HEAD \\
    && test "$(git rev-parse HEAD)" = "${run.commit}"
RUN pip install --no-cache-dir -e .
ENV PYTHONPATH=/app/src
`,
  };
  await Promise.all(Object.entries(entries).map(([name, body]) => writeFile(join(output, name), body,
    { mode: name.endsWith(".sh") ? 0o755 : 0o644 })));
  await Promise.all(["test.sh", "grade.py", "run_script.sh", "parser.py", "report.py"].map((name) =>
    copyFile(join(adapter.harness, name), join(output, "tests", name))));
  await Promise.all(["test.sh", "run_script.sh"].map((name) => chmod(join(output, "tests", name), 0o755)));
  await copyFile(join(adapter.harness, "requirements.txt"), join(output, "environment", "requirements.txt"));
  return output;
}

export async function exportArchive(run: Run) {
  const directory = await mkdtemp(join(tmpdir(), "task-foundry-export-"));
  try {
    await exportPackage(run, directory);
    const id = packageId(run);
    const filename = id + ".tar.gz";
    await requireCommand("tar", ["-czf", filename, id], { cwd: directory });
    return { filename, data: await readFile(join(directory, filename)) };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
