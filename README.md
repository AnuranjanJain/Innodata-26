<div align="center">

# Task Foundry

### A tested task factory for real software repositories

Turn a feature request into a Harbor task with requirements, a reference patch, feature tests, and regression checks. Review the evidence across the untouched baseline, working solution, and a deliberate mistake.

**Innodata AI Hackathon · Track 1 — Coding Task Factory**

[Open the workspace](https://task-foundry-innodata.vercel.app) · [Watch the demo](https://task-foundry-innodata.vercel.app/demo/task-foundry.mp4) · [Download the judge bundle](https://task-foundry-innodata.vercel.app/review-data/task-foundry-submission.tar.gz)

</div>

---

## Track 1, verified

The submission uses **Pallets Click**, one of the three repositories designated by the hackathon. Every generated package starts from the verified Click 8.5.1 release commit, `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`. We built five distinct feature tasks from this single baseline and packaged them in Harbor 0.25 format.

| Harbor 0.25.0 check | Result |
| --- | ---: |
| Baseline (`nop`) reward | **0.0 / 5 tasks** |
| Reference (`oracle`) reward | **1.0 / 5 tasks** |
| Docker trials | **10 completed · 0 errors** |
| Upstream regression checks | **379 passed in each job** |

Task packages include the feature instructions, pinned environment, reference solution, feature tests, and regression tests. The full commit, task definitions, and trial results are in the repository and judge bundle.

<details>
<summary>See the five generated feature tasks</summary>

| Feature | Behavior |
| --- | --- |
| Choice whitespace | Opt in to trimming whitespace around CLI choices |
| Scoped context state | Replace a context object temporarily and restore nested state |
| Mixed output lines | Read ordered lines from captured standard output and error |
| Command aliases | Add alternate command names without duplicate help entries |
| Parameter provenance | Inspect resolved parameters by their source |

</details>

## The review workspace

Compare task variants, inspect linked assertions and requirements, search test logs, replay saved runs, and export validated Harbor packages.

![Task Foundry workspace with the validation matrix and linked test evidence](docs/media/task-review-workspace.png)

<details>
<summary>Watch the task review and generation walkthroughs</summary>

**Trace a failing assertion to its requirement**

![Reviewing a failing test and comparing task variants](docs/media/trace-a-test-failure.gif)

**Generate and replay a task**

![Generating a guided task, validating it, and replaying the saved run](docs/media/generate-and-replay.gif)

</details>

## Run locally

The review workspace starts with the saved sample runs. To generate or replay tasks, install Node.js 22.18+, Git, and Python 3.12, then clone the verified Click baseline and install its test dependencies.

```sh
npm ci
mkdir -p .foundry
git clone --depth 1 --branch 8.5.1 \
  https://github.com/pallets/click.git .foundry/click
python3.12 -m venv .venv
.venv/bin/python -m pip install -r harness/requirements.txt -e .foundry/click
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). To rerun the bundled variants and build an archive:

```sh
npm run verify:submission
npm run foundry -- bundle .foundry/task-foundry-submission.tar.gz
```

Harbor verification requires Docker and Harbor 0.25.x. From the repository root, run the baseline and reference checks:

```sh
harbor run -p generated_tasks -a nop -k 1 -o .foundry/harbor -y
harbor run -p generated_tasks -a oracle -k 1 -o .foundry/harbor -y
```

## Built with

**Task pipeline** TypeScript · Node.js · Git<br>
**Task environments** Python · pytest · Harbor · Docker<br>
**Review workspace** React · Vite · Tailwind CSS · daisyUI

---

<div align="center">

[Technical report](docs/technical-report.md) · [Validation evidence](evidence/README.md) · [Hackathon participant guide](https://docs.google.com/document/d/1dk_C057AJFQsL5UzmNZ1YoQB7AWSml7go0NUrX-UrCM/edit)

</div>
