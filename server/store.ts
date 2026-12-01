import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { Run, RunSummary } from "../shared/contracts.ts";
import { root } from "./adapter.ts";

const data = resolve(root, process.env.FOUNDRY_RUNS_DIR ?? ".foundry/runs");
const samples = join(root, "samples");
const validId = /^[a-z0-9-]{1,80}$/;

export function shape(run: Run): RunSummary {
  return {
    id: run.id, input: run.input, stage: run.stage, mode: run.mode, createdAt: run.createdAt,
    title: run.attempts.at(-1)?.task?.title ?? run.input.intent,
  };
}

export async function save(run: Run, directory = data) {
  if (!validId.test(run.id)) throw new Error("Invalid run ID");
  const path = join(directory, run.id + ".json");
  const temp = path + "." + randomUUID() + ".tmp";
  const snapshot = JSON.stringify(run, null, 2) + "\n";
  await mkdir(dirname(path), { recursive: true });
  await writeFile(temp, snapshot);
  await rename(temp, path);
}

async function read(directory: string, id: string) {
  try {
    return JSON.parse(await readFile(join(directory, id + ".json"), "utf8")) as Run;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

export async function get(id: string) {
  if (!validId.test(id)) return undefined;
  return await read(data, id) ?? await read(samples, id);
}

export async function bundledRuns() {
  const names = (await readdir(samples)).filter((name) => name.endsWith(".json")).sort();
  return Promise.all(names.map(async (name) => {
    const id = name.slice(0, -5);
    const run = await read(samples, id);
    if (!run || !validId.test(id) || run.id !== id || run.mode !== "sample") throw new Error(`Invalid bundled sample ${name}.`);
    return run;
  }));
}

export async function list() {
  const names = await Promise.all([samples, data].map(async (directory) => {
    try { return await readdir(directory); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }));
  const ids = [...new Set(names.flat().filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)))];
  const runs = await Promise.all(ids.map(get));
  return runs.filter((run): run is Run => Boolean(run)).sort((left, right) =>
    Number(right.mode === "sample") - Number(left.mode === "sample") ||
    (left.mode === "sample" ? left.id.localeCompare(right.id) : right.createdAt.localeCompare(left.createdAt)));
}
