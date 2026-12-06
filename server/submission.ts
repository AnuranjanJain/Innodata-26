import { cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { variants } from "../shared/contracts.ts";
import type { Run, Variant } from "../shared/contracts.ts";
import { adapter, root } from "./adapter.ts";
import { exportPackage, packageId } from "./export.ts";
import { requireCommand } from "./process.ts";

export async function writeSubmission(runs: Run[], destination: string) {
  if (!runs.length) throw new Error("Select at least one validated run.");
  const ids = new Set<string>();
  const featurePatches = new Set<string>();
  for (const run of runs) {
    const patch = run.attempts.at(-1)?.task?.patches.tests;
    if (run.stage !== "validated" || !patch || !/^[a-z0-9-]{1,80}$/.test(run.id)) {
      throw new Error(`Run ${run.id} has no validated task.`);
    }
    if (ids.has(run.id) || featurePatches.has(patch)) throw new Error(`Duplicate task in selection: ${run.id}.`);
    ids.add(run.id);
    featurePatches.add(patch);
  }
  const tasks = [];
  for (const run of runs) {
    await exportPackage(run, join(destination, "generated_tasks"));
    const usages = run.attempts.flatMap((attempt) => attempt.usage);
    tasks.push({
      instance_id: packageId(run),
      run_id: run.id,
      generation_mode: run.mode,
      source_run_id: run.sourceId,
      model: run.model,
      wall_seconds: (Date.parse(run.updatedAt) - Date.parse(run.createdAt)) / 1000,
      model_calls: usages.length,
      attempts: run.attempts.length,
      n_input_tokens: usages.reduce((sum, usage) => sum + usage.input, 0),
      n_output_tokens: usages.reduce((sum, usage) => sum + usage.output, 0),
      n_cache_tokens: usages.reduce((sum, usage) => sum + usage.cache, 0),
    });
  }
  await writeFile(join(destination, "pipeline_run.json"), JSON.stringify({ pipeline: "task-foundry/0.1.0", tasks }, null, 2) + "\n");
}

const sourceEntries = [
  "index.html", "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts", "vercel.json",
  "src", "server", "shared", "public", "harness", "samples",
  "evidence/live-stderr-run.json", "evidence/local-verifier.txt", "evidence/harbor-results.json",
  "docs/technical-report.md",
];

function report(runs: Run[]) {
  const rows = runs.flatMap((run) => {
    const attempt = run.attempts.at(-1)!;
    return (Object.keys(variants) as Variant[]).map((variant) => {
      const tests = attempt.results[variant]!.tests;
      const count = (suite: "feature" | "regression", status: "pass" | "fail") =>
        tests.filter((test) => test.suite === suite && test.status === status).length;
      return `| ${run.id} | ${run.mode} | ${variants[variant]} | ${count("feature", "pass")} | ${count("feature", "fail")} | ${count("regression", "pass")} |`;
    });
  });
  return [
    "# Recorded validation",
    "",
    `Repository \`${adapter.repository}\` at \`${adapter.commit}\`.`,
    "",
    "This table is computed from the selected run manifests. See each manifest for per-test results, skipped tests, assertion values, and raw logs.",
    "",
    "| Run | Provenance | Variant | Feature passed | Feature failed | Regression passed |",
    "| --- | --- | --- | ---: | ---: | ---: |",
    ...rows, "",
  ].join("\n");
}

export async function bundleSubmission(runs: Run[], filename: string) {
  const target = resolve(filename);
  await mkdir(dirname(target), { recursive: true });
  const stage = await mkdtemp(join(dirname(target), ".foundry-bundle-"));
  const directory = join(stage, "task-foundry-submission");
  try {
    await writeSubmission(runs, directory);
    await Promise.all(sourceEntries.map((name) => cp(join(root, name), join(directory, name), {
      recursive: true, filter: (path) => !path.endsWith("__pycache__"),
    })));
    const manifests = join(directory, "manifests");
    await mkdir(manifests);
    await Promise.all(runs.map((run) => writeFile(join(manifests, `${run.id}.json`), JSON.stringify(run, null, 2) + "\n")));
    await writeFile(join(directory, "validation.md"), report(runs));
    await writeFile(join(directory, "README.md"), [
      "# Task Foundry · Submission bundle",
      "",
      "This bundle contains runnable source, the selected task packages, their manifests, and a validation summary. Review the pinned Click tasks at the root of generated_tasks/.",
      "",
      "## Open the review workspace",
      "",
      "Use Node.js 22.18 or newer. Run npm ci and npm run dev, then open http://127.0.0.1:5173.",
      "",
      "## Reproduce the bundled validation",
      "",
      "Use Git and Python 3.12. The following setup pins the Click checkout and Python dependencies.",
      "",
      "```sh",
      "mkdir -p .foundry",
      `git clone --depth 1 --branch 8.5.1 ${adapter.remote} .foundry/click`,
      "python3.12 -m venv .venv",
      ".venv/bin/python -m pip install -r harness/requirements.txt -e .foundry/click",
      "npm run verify:submission -- --baseline",
      ...runs.map((run) => `npm run foundry -- replay manifests/${run.id}.json`),
      "```",
      "",
      "Model-authored replays require Docker and the task-foundry-click:8.5.1 image built from harness/. Verification of the bundled templates uses the local Python environment.",
      "",
      "The three variants exercise missing behavior, a working reference, and a deliberate mistake. The recorded test outcomes are in validation.md and the complete logs are in manifests/.",
      "",
      "The format follows the official Track 1 Harbor 0.25.x guide. The checked-in samples use guided templates. See docs/technical-report.md for provenance, the verification scope, and the walkthrough.",
      "",
      "[Project source, setup details, and demos](https://github.com/AnuranjanJain/Innodata-26)",
      "",
    ].join("\n"));
    const archive = join(stage, "submission.tar.gz");
    await requireCommand("tar", ["-czf", archive, "task-foundry-submission"], { cwd: stage, timeout: 60_000 });
    await rename(archive, target);
    return target;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
