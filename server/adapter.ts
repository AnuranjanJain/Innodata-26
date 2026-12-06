import { constants } from "node:fs";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Pattern, TestResult } from "../shared/contracts.ts";
import { featurePath } from "../shared/contracts.ts";
import { command, requireCommand } from "./process.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));
const areas = {
  rule: { source: "src/click/types.py", regressions: ["tests/test_types/test_Choice.py", "tests/test_basic.py"], start: "class Choice(", end: "\nclass " },
  transition: { source: "src/click/core.py", regressions: ["tests/test_context.py"], start: "    def scope(", end: "\n    def find_root(" },
  view: { source: "src/click/testing.py", regressions: ["tests/test_testing.py"], start: "class Result:", end: "\nclass CliRunner:" },
  aliases: { source: "src/click/core.py", regressions: ["tests/test_commands.py", "tests/test_chain.py"], start: "class Group(Command):", end: "\nclass CommandCollection(" },
  provenance: { source: "src/click/core.py", regressions: ["tests/test_context.py", "tests/test_defaults.py"], start: "    def set_parameter_source(", end: "\nclass Command:" },
} satisfies Record<Pattern, { source: string; regressions: string[]; start: string; end: string }>;

const repository = "pallets/click";
const commit = "cf19179e8e2fd54c601378cec9e0d21bb12b6fb1";
const remote = `https://github.com/${repository}.git`;
const repo = resolve(root, process.env.FOUNDRY_REPO ?? ".foundry/click");
const harness = join(root, "harness");
const pythonSetting = process.env.FOUNDRY_PYTHON || join(root, ".venv/bin/python");
const python = pythonSetting.includes("/") ? resolve(root, pythonSetting) : pythonSetting;
const timeout = Number(process.env.FOUNDRY_TIMEOUT_MS ?? 45_000);
const gitEnv = { PATH: process.env.PATH, LANG: "C.UTF-8", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };

export const adapter = { repository, commit, remote, repo, areas, harness, gitEnv, python };

export async function checkout<T>(use: (cwd: string) => Promise<T>) {
  const directory = await mkdtemp(join(tmpdir(), "task-foundry-"));
  try {
    await requireCommand("git", ["clone", "--quiet", "--no-local", "--no-checkout", "--", repo, directory],
      { cwd: root, env: gitEnv });
    await requireCommand("git", ["checkout", "--quiet", "--detach", commit], { cwd: directory, env: gitEnv });
    return await use(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function context(pattern: Pattern) {
  const area = areas[pattern];
  const read = (path: string) => requireCommand("git", ["show", `${commit}:${path}`], { cwd: repo, env: gitEnv });
  const [source, ...tests] = await Promise.all([read(area.source), ...area.regressions.map(read)]);
  const start = source.indexOf(area.start);
  const end = source.indexOf(area.end, start + area.start.length);
  if (start < 0 || end < 0) throw new Error("The adapter could not locate its source context at the pinned commit.");
  return [{ path: area.source, excerpt: source.slice(start, end) }, ...tests.map((test, index) => ({
    path: area.regressions[index], excerpt: test.length > 12_000
      ? test.slice(Math.max(0, test.indexOf("click.Choice(") - 400), Math.max(0, test.indexOf("click.Choice(") - 400) + 12_000)
      : test,
  }))];
}

export async function apply(cwd: string, patch: string, allowedPath: string) {
  const options = { cwd, env: gitEnv, input: patch };
  const paths = await requireCommand("git", ["apply", "--numstat", "-z"], options);
  const entries = paths.split("\0").filter(Boolean);
  if (entries.length !== 1 || entries[0].split("\t")[2] !== allowedPath) {
    throw new Error(`Patch must affect only ${allowedPath}.`);
  }
  return requireCommand("git", ["apply", "--index", "--whitespace=nowarn"], options);
}

export async function suite(cwd: string, pattern: Pattern, kind: TestResult["suite"], isolated: boolean) {
  const files = kind === "feature" ? [featurePath] : areas[pattern].regressions;
  const report = `.foundry-${kind}.json`;
  const script = join(harness, "report.py");
  const env = { PATH: process.env.PATH, LANG: "C.UTF-8", HOME: cwd, PYTHONPATH: join(cwd, "src") };
  const image = process.env.FOUNDRY_IMAGE ?? "task-foundry-click:8.5.1";
  const name = cwd.split("/").at(-1) + "-" + kind;
  const args = [report, ...files];
  const dockerArgs = ["run", "--rm", "--pull=never", "--name", name, "--network", "none", "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges", "--pids-limit", "100", "--memory", "512m", "--read-only",
    "--user", `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`, "--tmpfs", "/tmp:rw,noexec,nosuid",
    "-v", `${cwd}:/workspace:rw`, "-v", `${harness}:/harness:ro`, "-w", "/workspace",
    "-e", "PYTHONPATH=/workspace/src", "-e", "HOME=/tmp", image, "python", "/harness/report.py", ...args];
  const result = await command(
    isolated ? "docker" : python,
    isolated ? dockerArgs : [script, ...args], { cwd, env, timeout },
  );
  if (isolated && result.error) await command("docker", ["rm", "-f", name], { cwd, env, timeout: 5000 });
  const reportPath = join(cwd, report);
  const logs = result.logs;
  if (result.error) return { tests: [], logs, error: result.error };
  try {
    const reportFile = await open(reportPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    let raw: string;
    try {
      const info = await reportFile.stat();
      if (!info.isFile() || info.size > 2_000_000) throw new Error("Invalid test report file.");
      raw = await reportFile.readFile("utf8");
    } finally {
      await reportFile.close();
    }
    const parsed = JSON.parse(raw) as { tests: Omit<TestResult, "suite">[]; setup: string[] };
    const tests = parsed.tests.map((test) => ({ ...test, suite: kind }));
    const error = parsed.setup.length || !tests.length || ![0, 1].includes(result.code ?? -1)
      ? parsed.setup[0] ?? `Suite did not complete (exit ${result.code}).` : undefined;
    return { tests, logs, error };
  } catch {
    return { tests: [], logs, error: `No test report was produced (exit ${result.code}).` };
  }
}
