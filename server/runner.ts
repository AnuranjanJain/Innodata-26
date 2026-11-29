import { randomUUID } from "node:crypto";
import { featurePath, checkId } from "../shared/contracts.ts";
import type { Attempt, Input, Run, Stage, Task, Variant, VariantResult } from "../shared/contracts.ts";
import { adapter, apply, checkout, suite } from "./adapter.ts";
import { configuredModel, generate } from "./generator.ts";

type Persist = (run: Run) => Promise<void>;
export function newRun(input: Input, mode: Run["mode"] = configuredModel ? "model" : "guided",
  id = randomUUID() as string): Run {
  const now = new Date().toISOString();
  return {
    version: 1, id, input, repository: adapter.repository, commit: adapter.commit,
    model: mode === "model" ? configuredModel ?? "Unconfigured" : "Task Foundry templates v1",
    mode, stage: "queued", attempts: [], createdAt: now, updatedAt: now, runnerPid: process.pid,
  };
}

async function verify(run: Run, task: Task, variant: Variant, isolated: boolean): Promise<VariantResult> {
  const started = Date.now();
  const result: VariantResult = { variant, tests: [], logs: "", durationMs: 0 };
  try {
    await checkout(async (cwd) => {
      if (variant !== "base") {
        await apply(cwd, task.patches[variant], adapter.areas[run.input.pattern].source);
      }
      const regression = await suite(cwd, run.input.pattern, "regression", isolated);
      result.tests.push(...regression.tests);
      result.logs = "[regression]\n" + regression.logs;
      if (regression.error) throw new Error("Regression setup or execution failed. " + regression.error);
      await apply(cwd, task.patches.tests, featurePath);
      const feature = await suite(cwd, run.input.pattern, "feature", isolated);
      result.tests.push(...feature.tests);
      result.logs += "\n\n[feature]\n" + feature.logs;
      if (feature.error) throw new Error("Feature setup or execution failed. " + feature.error);
    });
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
    result.logs += (result.logs ? "\n\n" : "") + result.error;
  }
  result.durationMs = Date.now() - started;
  return result;
}

function disagreement(task: Task, result: VariantResult, base?: VariantResult) {
  const regression = result.tests.filter((test) => test.suite === "regression");
  if (regression.some((test) => test.status === "fail" || test.status === "error")) {
    return "An upstream regression test failed.";
  }
  if (!regression.some((test) => test.status === "pass")) return "No upstream regression test passed.";
  if (base) {
    const ids = (rows: typeof regression) => rows.map((test) => test.id + "=" + test.status).sort().join("\n");
    if (ids(regression) !== ids(base.tests.filter((test) => test.suite === "regression"))) {
      return "The upstream regression outcomes differ from the starting repository.";
    }
  }
  const feature = result.tests.filter((test) => test.suite === "feature");
  if (feature.length !== task.checks.length) return "Collected feature tests differ from the specification mapping.";
  for (const check of task.checks) {
    const row = feature.find((test) => test.id === checkId(check.name));
    const expected = result.variant === "base" ? check.baseline
      : result.variant === "mistake" && check.name === task.target ? "fail" : "pass";
    if (!row || row.status !== expected) return `${check.name} should ${expected} but reported ${row?.status ?? "missing"}.`;
    if (expected === "fail" && (!Object.hasOwn(row, "expected") || !Object.hasOwn(row, "actual"))) {
      return `${check.name} failed without a recorded expected and actual value.`;
    }
  }
}

export async function execute(run: Run, persist: Persist, source?: Run) {
  let writes = Promise.resolve();
  const save = () => {
    const snapshot = structuredClone(run);
    writes = writes.then(() => persist(snapshot));
    return writes;
  };
  const advance = async (stage: Stage) => {
    run.stage = stage;
    if (stage === "validated" || stage === "failed") delete run.runnerPid;
    run.updatedAt = new Date().toISOString();
    await save();
  };
  const savedTask = source?.attempts.at(-1)?.task;
  const isolated = run.mode === "model" || source?.mode === "model" ||
    (source?.mode === "replay" && source.model !== "Task Foundry templates v1");
  for (let number = 1; number <= (run.mode === "model" ? 2 : 1); number++) {
    const previous = run.attempts.at(-1);
    const attempt: Attempt = { number, results: {}, usage: [] };
    run.attempts.push(attempt);
    try {
      if (source && (!savedTask || source.stage !== "validated" || source.commit !== run.commit || source.repository !== run.repository)) {
        throw new Error("Replay requires a validated package at the adapter's pinned repository and commit.");
      }
      const feedback = previous?.failure ? [previous.failure.message, previous.results[previous.failure.stage as Variant]?.logs]
        .filter(Boolean).join("\n").slice(-5500) : undefined;
      attempt.task = savedTask ?? await generate(run.input, attempt, run.mode === "replay" ? "guided" : run.mode, advance, save, feedback);
      await save();
      for (const variant of ["base", "reference", "mistake"] as const) {
        await advance(variant);
        const result = await verify(run, attempt.task, variant, isolated);
        attempt.results[variant] = result;
        const mismatch = result.error ?? disagreement(attempt.task, result, variant === "base" ? undefined : attempt.results.base);
        if (mismatch) attempt.failure ??= { stage: variant, kind: result.error ? "infrastructure" : "validation", message: mismatch };
        await save();
        if (result.error) break;
      }
      if (!attempt.failure) {
        await advance("validated");
        return run;
      }
    } catch (error) {
      attempt.failure = { stage: run.stage, kind: "infrastructure", message: error instanceof Error ? error.message : String(error) };
      await save();
    }
    if (attempt.failure.kind === "infrastructure" && run.stage !== "patches") break;
  }
  await advance("failed");
  return run;
}
