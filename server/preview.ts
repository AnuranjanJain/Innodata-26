import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Run, WorkspaceConfig } from "../shared/contracts.ts";
import { featuredEvidence } from "../shared/preview.ts";
import type { PreviewBootstrap } from "../shared/preview.ts";
import { adapter, root } from "./adapter.ts";
import { exportArchive } from "./export.ts";
import { bundledRuns, shape } from "./store.ts";
import { bundleSubmission } from "./submission.ts";

const dist = join(root, "dist-preview");
const output = join(dist, "review-data");
const samples = await bundledRuns();
const demo = JSON.parse(await readFile(join(root, "evidence", "live-stderr-run.json"), "utf8")) as Run;
const runs = [...samples, demo];
const ids = runs.map((run) => run.id);
if (new Set(ids).size !== ids.length || ids.some((id) => !/^[a-z0-9-]{1,80}$/.test(id))) throw new Error("Invalid public run catalog.");
const config: WorkspaceConfig = {
  execution: "preview", repository: adapter.repository, commit: adapter.commit, model: null,
  bundleUrl: "/review-data/task-foundry-submission.tar.gz",
};
if (!samples.length) throw new Error("The preview needs a bundled sample.");
const bootstrap: PreviewBootstrap = { config, runs: runs.map(shape), featured: featuredEvidence(samples[0]) };
const index = join(dist, "index.html");
const shell = await readFile(index, "utf8");
const data = JSON.stringify(bootstrap).replace(/</g, "\\u003c");
await Promise.all(["runs", "packages"].map((path) => mkdir(join(output, path), { recursive: true })));
await Promise.all([
  writeFile(index, shell.replace("</body>", `<script id="foundry-preview" type="application/json">${data}</script>\n  </body>`)),
  writeFile(join(output, "config.json"), JSON.stringify(config)),
  writeFile(join(output, "runs.json"), JSON.stringify(bootstrap.runs)),
  ...runs.map(async (run) => {
    const archive = await exportArchive(run);
    await Promise.all([
      writeFile(join(output, "runs", `${run.id}.json`), JSON.stringify(run)),
      writeFile(join(output, "packages", `${run.id}.tar.gz`), archive.data),
    ]);
  }),
  bundleSubmission(samples, join(output, "task-foundry-submission.tar.gz")),
]);
console.log(`Built a public review archive with ${runs.length} recorded runs and ${samples.length} submission packages.`);
