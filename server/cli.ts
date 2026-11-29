import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseInput, stageLabels } from "../shared/contracts.ts";
import type { Run, Stage } from "../shared/contracts.ts";
import { root } from "./adapter.ts";
import { exportPackage, packageId } from "./export.ts";
import { execute, newRun } from "./runner.ts";
import { sampleInputs } from "./seeds.ts";
import { get, list, save, shape } from "./store.ts";

async function runTask(run: Run, source?: Run, directory?: string) {
  let previous: Stage | undefined;
  await execute(run, async (snapshot) => {
    await save(snapshot, directory);
    if (snapshot.stage !== previous) console.log(stageLabels[snapshot.stage]);
    previous = snapshot.stage;
  }, source);
  console.log(`Run ${run.id}`);
  for (const attempt of run.attempts) {
    if (attempt.failure) {
      console.error(`Attempt ${attempt.number} · ${stageLabels[attempt.failure.stage]} · ${attempt.failure.kind}\n${attempt.failure.message}`);
      process.exitCode = 1;
    }
    for (const result of Object.values(attempt.results)) {
      console.log(`${result.variant}: ${result.tests.filter((test) => test.status === "pass").length} passed, ${result.tests.filter((test) => test.status === "fail").length} failed`);
      if (result.error || process.argv.includes("--logs")) console.log(result.logs);
    }
  }
  process.exitCode = run.stage === "validated" ? 0 : 1;
}

async function sourceRun(id: string | undefined) {
  if (!id) throw new Error("Provide a run ID or a saved manifest path.");
  const run = id.endsWith(".json") ? JSON.parse(await readFile(resolve(id), "utf8")) as Run : await get(id);
  if (!run) throw new Error("Run not found.");
  return run;
}

async function main() {
  const [action, id, ...args] = process.argv.slice(2).filter((arg) => arg !== "--logs");
  if (action === "list") {
    for (const run of await list()) {
      const summary = shape(run);
      console.log(`${summary.id}  ${summary.stage}  ${summary.title}`);
    }
  } else if (action === "generate") {
    await runTask(newRun(parseInput({ pattern: id, intent: args.join(" ") })));
  } else if (action === "replay") {
    const source = await sourceRun(id);
    const run = newRun(source.input, "replay");
    run.sourceId = source.id;
    run.model = source.model;
    await runTask(run, source);
  } else if (action === "export") {
    console.log(await exportPackage(await sourceRun(id), resolve(args[0] ?? "generated_tasks")));
  } else if (action === "samples") {
    for (const [index, [pattern, intent]] of Object.entries(sampleInputs).entries()) {
      const run = newRun(parseInput({ pattern, intent }), "sample", `sample-0${index + 1}-${pattern}`);
      await runTask(run, undefined, join(root, "samples"));
      if (run.stage !== "validated") break;
    }
  } else if (action === "submission") {
    const destination = resolve(id ?? ".");
    const tasks = [];
    for (const run of (await list()).filter((value) => value.mode === "sample")) {
      await exportPackage(run, join(destination, "generated_tasks"));
      const usages = run.attempts.flatMap((attempt) => attempt.usage);
      tasks.push({ instance_id: packageId(run), model: run.model,
        wall_seconds: (Date.parse(run.updatedAt) - Date.parse(run.createdAt)) / 1000,
        model_calls: usages.length, attempts: run.attempts.length,
        n_input_tokens: usages.reduce((sum, usage) => sum + usage.input, 0),
        n_output_tokens: usages.reduce((sum, usage) => sum + usage.output, 0),
        n_cache_tokens: usages.reduce((sum, usage) => sum + usage.cache, 0) });
    }
    if (!tasks.length) throw new Error("Generate samples first.");
    await writeFile(join(destination, "pipeline_run.json"), JSON.stringify({ pipeline: "task-foundry/0.1.0", tasks }, null, 2) + "\n");
  } else {
    throw new Error("Commands: list, generate <rule|transition|view> <intent>, replay <run ID|manifest.json>, export <run ID> [directory], samples, submission [directory]. Add --logs to show full validation logs.");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
