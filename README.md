<h1 align="center">
  <img src="docs/media/readme-banner.svg" alt="Task Foundry" width="1080">
</h1>

<p align="center">
  Task Foundry turns a feature request into a coding task with requirements, a reference patch, and tests that distinguish missing, correct, and partially correct implementations.
</p>

<p align="center">
  <a href="https://task-foundry-innodata.vercel.app"><strong>Open workbench</strong></a>
  · <a href="https://task-foundry-innodata.vercel.app/demo/task-foundry.mp4">Watch the demo</a>
  · <a href="https://task-foundry-innodata.vercel.app/review-data/task-foundry-submission.tar.gz">Download judge bundle</a>
  · <a href="https://task-foundry-innodata.vercel.app/demo/task-foundry-submission.pdf">Solution deck</a>
</p>

## Track 1 validation

For Innodata’s Coding Task Factory track, Task Foundry uses **Pallets Click**, one of the three designated repositories. All five packages start from **Click 8.5.1** at the verified commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`, recorded in each `task.toml`. [Pinned commit][baseline] · [Participant guide][guide]

| Generated task | What it adds | Harbor `nop` | Harbor `oracle` | Local mistake | Regressions |
| --- | --- | ---: | ---: | ---: | ---: |
| [Choice whitespace][choice] | Opt-in trimming around CLI choices | 0.0 | 1.0 | 0.5 | 110 |
| [Scoped context][context] | Temporary context objects with nested state restoration | 0.0 | 1.0 | 0.5 | 30 |
| [Mixed output lines][streams] | Ordered lines from captured terminal output | 0.0 | 1.0 | 0.5 | 44 |
| [Command aliases][aliases] | Alternate command names with one canonical help entry | 0.0 | 1.0 | 0.5 | 119 |
| [Parameter provenance][source] | Query resolved values by parameter source | 0.0 | 1.0 | 0.5 | 76 |

**Harbor 0.25.0 and Docker 28.5.1 completed 10 trials with zero errors.** The untouched baseline failed all feature checks, and the reference passed them all. Both Harbor jobs passed all **379** upstream regression checks in the matrix. The local mistake column shows the reward from the exported verifier when the deliberate patch passed one of two feature checks. [Harbor results](evidence/harbor-results.json) · [Local validation evidence](evidence/README.md)

## See how a task is graded

Open a saved run to compare the three variants, follow a failed assertion to its requirement, and read the original pytest output. The public workbench serves recorded evidence. The local runner generates and replays tasks.

[![Review workspace showing a deliberate failure and its linked requirement](docs/media/task-review-workspace.png)][failed-run]

<details>
<summary><strong>Trace a failed test to its requirement</strong> · 10 seconds</summary>

![A Click review run highlights a failed requirement, compares the three variants, and opens the test matrix](docs/media/readme-review.gif)

</details>

<details>
<summary><strong>Generate and replay a task</strong> · 13 seconds</summary>

![The local workbench generates a stderr line view, validates it, and replays the saved run](docs/media/readme-generate.gif)

</details>

## From intent to Harbor package

The generator turns a structured feature request into requirements, feature tests, a reference patch, and a deliberate mistake. The runner checks the baseline, reference, and mistake in clean checkouts, saves the test results, and exports the validated run. The five submitted packages use deterministic guided templates. The optional model integration was exercised with stubbed responses. [Technical report](docs/technical-report.md)

| Harbor package component | Contents |
| --- | --- |
| `task.toml` | Task metadata, Click baseline, and expected rewards |
| `instruction.md` | Feature requirements and acceptance criteria |
| `environment/` | Dockerfile and pinned test dependencies |
| `solution/` | Reference patch and script to apply it |
| `tests/` | Feature and regression lists, runner, and reward calculation |

## Run it locally

With Node.js 22.18 or newer, run `npm ci` and `npm run dev`, then open [the local workbench](http://127.0.0.1:5173). Saved runs are available immediately.

<details>
<summary><strong>Set up the Click runner and generate a task</strong></summary>

With Git and Python 3.12 installed, run these commands from the repository root.

```sh
mkdir -p .foundry
git clone --depth 1 --branch 8.5.1 https://github.com/pallets/click.git .foundry/click
test "$(git -C .foundry/click rev-parse HEAD)" = cf19179e8e2fd54c601378cec9e0d21bb12b6fb1
python3.12 -m venv .venv
.venv/bin/python -m pip install -r harness/requirements.txt -e .foundry/click
npm run foundry -- generate view "Expose captured stderr as lines, preserving empty lines."
```

Run `npm run verify:submission` to check all 15 local variants. Run `npm run foundry -- bundle` to create the judge archive.

</details>

<details>
<summary><strong>Reproduce the Harbor trials</strong></summary>

With Docker running and Harbor 0.25.x installed, run both jobs from the repository root.

```sh
harbor run -p generated_tasks -a nop -k 1 -o .foundry/harbor -y
harbor run -p generated_tasks -a oracle -k 1 -o .foundry/harbor -y
```

</details>

**Pipeline** TypeScript, Node.js, Git · **Validation** Python, pytest, Docker, Harbor · **Workbench** React, Vite, Tailwind CSS, daisyUI

[baseline]: https://github.com/pallets/click/commit/cf19179e8e2fd54c601378cec9e0d21bb12b6fb1
[guide]: https://docs.google.com/document/d/1dk_C057AJFQsL5UzmNZ1YoQB7AWSml7go0NUrX-UrCM/edit
[failed-run]: https://task-foundry-innodata.vercel.app/?run=sample-01-rule&variant=mistake
[choice]: generated_tasks/pallets__click-trim-whitespace-in-choices-edd6f670/
[context]: generated_tasks/pallets__click-temporarily-replace-a-context-object-eeab3722/
[streams]: generated_tasks/pallets__click-expose-mixed-terminal-output-as-lines-e8158e85/
[aliases]: generated_tasks/pallets__click-register-command-aliases-without-duplicate-help-afe76453/
[source]: generated_tasks/pallets__click-inspect-resolved-parameters-by-source-402d6233/
