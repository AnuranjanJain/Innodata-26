import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { variants } from "../shared/contracts.ts";
import type { Variant } from "../shared/contracts.ts";
import { adapter, apply, checkout, root } from "./adapter.ts";
import { exportPackage } from "./export.ts";
import { requireCommand } from "./process.ts";
import { execute, newRun } from "./runner.ts";
import { bundledRuns } from "./store.ts";

const directory = await mkdtemp(join(tmpdir(), "foundry-submission-check-"));
try {
  const samples = await bundledRuns();
  assert(samples.length > 0, "No bundled samples");
  const interpreter = await requireCommand(adapter.python, ["-c", "import sys; print(sys.executable)"], { cwd: root });
  if (process.argv.includes("--baseline")) {
    await checkout(async (cwd) => {
      const baseline = await requireCommand(adapter.python, ["-m", "pytest", "-q"], {
        cwd, timeout: 120_000, env: {
          ...adapter.gitEnv, HOME: cwd, TERM: "xterm-256color",
          PYTHONPATH: join(cwd, "src"), PYTEST_DISABLE_PLUGIN_AUTOLOAD: "1",
        },
      });
      console.log(`Upstream suite at ${adapter.commit}\n${baseline}`);
    });
  }
  for (const original of samples) {
    const replay = newRun(original.input, "replay");
    replay.model = original.model;
    await execute(replay, async () => {}, original);
    assert.equal(replay.stage, "validated", JSON.stringify(replay.attempts.at(-1)?.failure));
    const packagePath = await exportPackage(replay, directory);
    const task = replay.attempts.at(-1)!.task!;
    for (const variant of Object.keys(variants) as Variant[]) {
      await checkout(async (cwd) => {
        if (variant !== "base") await apply(cwd, task.patches[variant], adapter.areas[replay.input.pattern].source);
        const logs = join(cwd, ".verifier");
        await mkdir(logs);
        await requireCommand(adapter.python, [join(packagePath, "tests", "grade.py")], {
          cwd, env: {
            ...adapter.gitEnv, PATH: dirname(interpreter) + delimiter + (process.env.PATH ?? ""),
            PYTHONDONTWRITEBYTECODE: "1", FOUNDRY_VERIFIER_APP: cwd, FOUNDRY_VERIFIER_LOGS: logs,
          },
        });
        const details = JSON.parse(await readFile(join(logs, "grading_details.json"), "utf8"));
        const { reward } = JSON.parse(await readFile(join(logs, "reward.json"), "utf8"));
        assert.equal(details.error, undefined, details.error);
        assert.equal(details.p2p_passed, details.p2p_total);
        assert(details.p2p_total > 0);
        if (variant === "base") assert.equal(reward, 0);
        if (variant === "reference") assert.equal(reward, 1);
        if (variant === "mistake") assert(reward < 1, "Verifier accepted the deliberate mistake");
        console.log(`${original.id} · ${variants[variant]} · reward ${reward} · ${details.p2p_passed}/${details.p2p_total} regressions passed`);
      });
    }
  }
  console.log(`Verified ${samples.length} packages using fresh checkouts and the exported Python verifier.`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
