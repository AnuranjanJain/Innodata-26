# Task Foundry

**Generate coding tasks and verify that their tests catch the behavior they claim to check.**

Built for Innodata Track 1 · Coding Task Factory

[Live workspace](https://task-foundry-innodata.vercel.app) · [Download judge bundle](https://task-foundry-innodata.vercel.app/review-data/task-foundry-submission.tar.gz) · [Demo video](https://task-foundry-innodata.vercel.app/demo/task-foundry.mp4) · [Submission slides](https://task-foundry-innodata.vercel.app/demo/task-foundry-submission.pdf) · [Run locally](#run-locally)

Task Foundry turns a feature intent into a spec, tests, and a reference patch. Each package also includes a deliberately flawed variant that tests whether a specific assertion detects the intended mistake. The judge bundle contains **5 distinct tasks**, **15 checked variants**, and reproducible evidence from **379 regression checks** across the five tasks.

---

## Judge walkthrough

1. **Inspect a failure.** Open the whitespace task and find `REQ-02`. The deliberate patch rejects a tab-padded choice that the reference accepts. [Open the failing variant](https://task-foundry-innodata.vercel.app/?run=sample-01-rule&variant=mistake)
2. **Compare evidence.** Select **Test matrix** to see the same assertion across the starting repo, reference, and deliberate mistake. Open **Logs** for the original pytest output or **Export** for the task package.
3. **Reproduce the result.** Download the judge bundle for the runnable source, manifests, and validation summary. The hosted viewer serves recorded evidence. The local runner generates and replays tasks. [Download the judge bundle](https://task-foundry-innodata.vercel.app/review-data/task-foundry-submission.tar.gz)

![Task Foundry Workbench showing the recorded verdict for each sample variant](docs/media/workbench-home.png)

Rebuild the same bundle locally, or supply a destination filename followed by the validated run IDs or manifest paths you want to submit.

```sh
npm run verify:submission
npm run foundry -- bundle .foundry/task-foundry-submission.tar.gz
```

The verification command replays each bundled sample and independently runs its exported Python verifier on fresh checkouts. The expected rewards are `0.0` for the starting repo, `1.0` for the reference, and `0.5` for the deliberate mistake in these five samples.

### Workbench performance

Lighthouse 13.7.0 mobile audits of the previous and updated production previews used the same local server and gzip settings. The audit started at the Workbench with an empty browser cache.

| Metric | Previous build | Updated build |
| --- | ---: | ---: |
| Performance score | 96 | 100 |
| Largest Contentful Paint | 0.9 s | 0.8 s |
| Cumulative Layout Shift | 0.126 | 0 |
| Total transferred | 172 KiB | 137 KiB |

The hosted build embeds the Workbench catalog and summary so it can render immediately. It fetches full run evidence and loads the review and terminal code when opened. The Vercel preview builds into `dist-preview/`. The local runner serves `dist/`.

---

## Watch it work

### Trace a failed test to the code

Jump from the failed assertion to its requirement, switch between the starting repo, reference, and deliberate mistake, then inspect the feature-test patch and logs.

<details>
<summary>Play the failure-review recording</summary>

![Animation of the reviewer opening a linked requirement, comparing variants, and inspecting the feature-test patch and logs](docs/media/trace-a-test-failure.gif)

</details>

The dedicated **Terminal** shows the original pytest output with line numbers and highlights passing checks in green and failures in red. Select a run and variant, then search, filter, wrap long lines, switch to plain text, or download the original log.

![Task Foundry terminal showing green passing pytest output and red assertion failures with filtering controls](docs/media/terminal-output.png)

### Generate and replay a package

Enter a fresh request for a line-by-line view of captured stderr. Guided mode builds and validates the package, then **Replay** runs the same checks from clean checkouts.

<details>
<summary>Play the guided generation and replay recording</summary>

![Animation of a fresh guided request progressing through validation, followed by replay of the saved run](docs/media/generate-and-replay.gif)

</details>

<details>
<summary>See the review workspace, run history, and mobile layout</summary>

![Task review showing a deliberate Click mistake, its linked requirement, and expected versus actual output](docs/media/task-review-workspace.png)

| Searchable run history | Mobile review |
| --- | --- |
| <img src="docs/media/run-history.png" alt="Run history with status totals, filters, and review links" width="680"> | <img src="docs/media/mobile-review.png" alt="Mobile Task Foundry showing requirements and validation" width="220"> |

</details>

---

## Run locally

### Open the workspace

Install Node.js 22.18 or newer and run the following from the project root. The saved sample runs open immediately.

```sh
npm ci
npm run dev
```

Open [Task Foundry on localhost](http://127.0.0.1:5173). Use **Run history** or press **Ctrl+K** (**⌘K** on macOS) to find a run. **Copy link** preserves the selected task and variant. For a production build, use `npm run build` followed by `npm start`.

### Generate, replay, and export locally

Install Git, Python 3.12, and `tar`. The full upstream baseline also uses the `less` pager. Set up the pinned [Click 8.5.1 checkout](https://github.com/pallets/click/commit/cf19179e8e2fd54c601378cec9e0d21bb12b6fb1) and its test dependencies.

```sh
mkdir -p .foundry
git clone --depth 1 --branch 8.5.1 https://github.com/pallets/click.git .foundry/click
python3.12 -m venv .venv
.venv/bin/python -m pip install -r harness/requirements.txt -e .foundry/click
```

In the workspace, select **Generate task → Add a derived view** and enter “Expose captured stderr as lines, preserving empty lines.” All five guided patterns work without model credentials. A validated run can be replayed or exported as a compressed task directory.

### Enable model generation

Add the approved provider settings to a local `.env` file. The endpoint accepts OpenAI-compatible chat completions. Credentials stay server-side.

```dotenv
FOUNDRY_MODEL=provider/model-id
FOUNDRY_MODEL_KEY=your-team-key
FOUNDRY_MODEL_URL=https://openrouter.ai/api/v1/chat/completions
```

```sh
docker build -t task-foundry-click:8.5.1 harness
npm run dev
```

Model-authored code runs in a network-disabled Docker container. Replaying a model-authored run also uses Docker and needs no model key. The [project status](#submission-status) records which parts of this flow have been verified.

<details>
<summary>Runner configuration</summary>

| Variable | Purpose |
| --- | --- |
| `FOUNDRY_REPO` | Path to another local checkout containing the pinned Click commit |
| `FOUNDRY_PYTHON` | Python executable with the pinned dependencies for guided tasks |
| `FOUNDRY_IMAGE` | Docker image for model-authored validation |
| `FOUNDRY_TIMEOUT_MS` | Timeout for each test suite |
| `FOUNDRY_RUNS_DIR` | Directory for saved run manifests |
| `PORT` | Loopback server port, default `5173` |

</details>

---

## How validation works

Model mode drafts requirements with stable IDs first. Separate requests write the feature tests and reference patch, then a fourth request introduces a mistake aimed at one check. The runner applies each variant in its own checkout of the same commit and retains the test IDs, assertion values, and raw logs. A failed model validation can trigger one more generation attempt. Both attempts remain available for review.

| Variant | What the runner expects |
| --- | --- |
| **Starting repo** | Tests for the missing behavior fail as declared. Upstream regression tests pass. |
| **Reference solution** | Feature tests and upstream regression tests pass. |
| **Deliberate mistake** | The targeted feature assertion fails. Other feature tests and upstream regression tests pass. |

Patch errors, setup failures, and timeouts are recorded as infrastructure failures. Export becomes available after validation. The React workspace and CLI share the TypeScript runner and the same saved run format.

## Sample tasks and results

Each of the five bundled tasks passed local validation across all variants. The local runs preserved **379 upstream regression checks** across the five samples. The definitions were reviewed against the recorded expected and actual values. The exported packages came directly from the guided pipeline.

| Sample | Behavior under test | Deliberate mistake | Regression checks per variant |
| --- | --- | --- | ---: |
| [Choice whitespace](samples/sample-01-rule.json) | Opt-in token normalization that preserves the original choice | Trims spaces and leaves surrounding tabs | 110 |
| [Scoped context object](samples/sample-02-transition.json) | Restore nested state after a scope exits | Restores state only on normal exit | 30 |
| [Mixed output lines](samples/sample-03-view.json) | Derive ordered lines from stdout and stderr | Drops interior blank lines | 44 |
| [Command aliases](samples/sample-04-aliases.json) | Route alternate command names while preserving canonical help entries | Registers aliases as duplicate displayed commands | 119 |
| [Parameter provenance](samples/sample-05-provenance.json) | Inspect resolved parameters by source | Drops False, zero, and None | 76 |

[Generated task packages](generated_tasks/) · [Verifier results and browser checks](evidence/README.md) · [Run timings and model usage](pipeline_run.json) · [Technical report](docs/technical-report.md)

---

## CLI reference

| Action | Command |
| --- | --- |
| List saved runs | `npm run foundry -- list` |
| Generate a guided task | `npm run foundry -- generate view "Expose captured stderr as lines, preserving empty lines."` |
| Replay a manifest with logs | `npm run foundry -- replay samples/sample-01-rule.json --logs` |
| Export a validated run | `npm run foundry -- export sample-01-rule generated_tasks` |
| Rebuild the bundled samples | `npm run foundry -- samples` |
| Export the bundled samples and usage log | `npm run foundry -- submission` |
| Build a standalone judge bundle | `npm run foundry -- bundle` |
| Reproduce the sample verifier results | `npm run verify:submission` |

The local API uses `POST /api/runs` for generation and replay, `GET /api/runs` for history, `GET /api/runs/:id` for status and evidence, and `GET /api/runs/:id/export` for downloads.

## Submission status

The five bundled tasks use guided templates. In Harbor 0.25.0 with Docker 28.5.1, all five scored 0.0 with the nop agent and 1.0 with the oracle. Both jobs passed all 379 task-specific regression checks and completed without errors. The local mutation checks passed, and the optional model integration was exercised with stubbed responses. [Official participant guide](https://docs.google.com/document/d/1dk_C057AJFQsL5UzmNZ1YoQB7AWSml7go0NUrX-UrCM/edit) · [Validation evidence](evidence/README.md)

To rerun the Harbor baselines, start Docker, install `harbor==0.25.*`, and run these jobs from the repository root.

```sh
harbor run -p generated_tasks -a nop -k 1 -o .foundry/harbor -y
harbor run -p generated_tasks -a oracle -k 1 -o .foundry/harbor -y
```
