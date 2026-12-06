<h1 align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/readme-banner.svg">
    <img src="docs/media/readme/title.gif" alt="Task Foundry · Innodata Coding Task Factory" width="1080">
  </picture>
</h1>

<p align="center">
  Task Foundry turns a feature request into a coding task with requirements, a reference patch, and tests that distinguish missing, correct, and partially correct implementations.
</p>

<p align="center">
  <a href="https://task-foundry-innodata.vercel.app"><img src="docs/media/readme/workbench.svg" alt="Open workbench"></a>
  <a href="#demo"><img src="docs/media/readme/demo.svg" alt="Watch demo"></a>
  <a href="https://task-foundry-innodata.vercel.app/review-data/task-foundry-submission.tar.gz"><img src="docs/media/readme/bundle.svg" alt="Download judge bundle"></a>
  <a href="https://task-foundry-innodata.vercel.app/demo/task-foundry-submission.pdf"><img src="docs/media/readme/deck.svg" alt="Download solution deck"></a>
</p>

## Demo

In 67 seconds, trace a failing test to its requirement, compare the three implementations, and generate, replay, and export a new Harbor task. [Watch the 4K original](https://task-foundry-innodata.vercel.app/demo/task-foundry.mp4)

https://github.com/user-attachments/assets/3d845573-d548-4fb0-a2aa-8f700a93f831

## Track 1 validation

Task Foundry uses **Pallets Click**, one of the three repositories designated for Innodata’s Coding Task Factory track. Each package records the verified **Click 8.5.1** commit, `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`, in its `task.toml`.

<p>
  <a href="https://github.com/pallets/click/commit/cf19179e8e2fd54c601378cec9e0d21bb12b6fb1"><img src="docs/media/readme/commit.svg" alt="View pinned Click commit"></a>
  <a href="https://docs.google.com/document/d/1dk_C057AJFQsL5UzmNZ1YoQB7AWSml7go0NUrX-UrCM/edit"><img src="docs/media/readme/guide.svg" alt="Read the participant guide"></a>
</p>

**5 tasks · 10 Harbor trials · 0 errors · 379 upstream checks passed in each Harbor job.**

| Click task | Feature under test | Harbor reward<br>`nop` → `oracle` | Local mistake | Regressions |
| :--- | :--- | :---: | :---: | ---: |
| [Choice whitespace][choice] | Opt-in trimming around CLI choices | `0.0` → **1.0** | `0.5` | 110 |
| [Scoped context][context] | Restore a temporary context object on exit | `0.0` → **1.0** | `0.5` | 30 |
| [Mixed output lines][streams] | Read ordered lines from captured terminal output | `0.0` → **1.0** | `0.5` | 44 |
| [Command aliases][aliases] | Use alternate command names with one help entry | `0.0` → **1.0** | `0.5` | 119 |
| [Parameter provenance][source] | Find resolved values by parameter source | `0.0` → **1.0** | `0.5` | 76 |

Harbor 0.25.0 ran the baseline (`nop`) and reference (`oracle`) jobs in Docker 28.5.1. In each local mistake trial, the deliberate patch passed one of two feature checks. [Harbor results](evidence/harbor-results.json) · [Local validation evidence](evidence/README.md)

## See how a task is graded

Open a saved run to compare the three variants, follow a failed assertion to its requirement, and read the original pytest output. The public workbench serves recorded evidence. The local runner generates and replays tasks.

[![Review workspace showing a deliberate failure and its linked requirement](docs/media/task-review-workspace.png)][failed-run]

| Workbench | Terminal |
| --- | --- |
| [![Task Foundry home with the saved-run summary](docs/media/workbench-home.png)](https://task-foundry-innodata.vercel.app) | [![Pytest logs with passing and failing assertions](docs/media/terminal-output.png)](docs/media/terminal-output.png) |

<details>
<summary><strong>More screenshots and short walkthroughs</strong></summary>

| Saved runs | Mobile review |
| --- | --- |
| [![Saved run history and outcomes](docs/media/run-history.png)](docs/media/run-history.png) | [<img src="docs/media/mobile-review.png" alt="Task review on a phone" width="190">](docs/media/mobile-review.png) |

**Trace a failed test to its requirement**

![A Click review run highlights a failed requirement, compares the three variants, and opens the test matrix](docs/media/readme-review.gif)

**Generate and replay a task**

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

**Open the workbench** with Git and Node.js 22.18 or newer. The saved sample runs come with the repository.

```sh
git clone https://github.com/AnuranjanJain/Innodata-26.git task-foundry
cd task-foundry
npm ci
npm run dev
```

Open [localhost:5173](http://127.0.0.1:5173) and select **Trim whitespace in choices** to inspect the sample. Leave the server running and use a second terminal for the commands below.

<details>
<summary><strong>Set up the Click runner and generate a task</strong></summary>

Install Python 3.12. From the project root, clone Click, verify the commit, and install its dependencies.

```sh
mkdir -p .foundry
git clone --depth 1 --branch 8.5.1 https://github.com/pallets/click.git .foundry/click
test "$(git -C .foundry/click rev-parse HEAD)" = cf19179e8e2fd54c601378cec9e0d21bb12b6fb1
python3.12 -m venv .venv
.venv/bin/python -m pip install -r harness/requirements.txt -e .foundry/click
npm run foundry -- generate view "Expose captured stderr as lines, preserving empty lines."
```

The CLI prints the new run ID. Open that run under **Run history** to compare the variants and export its Harbor package. Use `npm run verify:submission` to check all 15 bundled variants, or `npm run foundry -- bundle` to rebuild the judge archive.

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

[failed-run]: https://task-foundry-innodata.vercel.app/?run=sample-01-rule&variant=mistake
[choice]: generated_tasks/pallets__click-trim-whitespace-in-choices-edd6f670/
[context]: generated_tasks/pallets__click-temporarily-replace-a-context-object-eeab3722/
[streams]: generated_tasks/pallets__click-expose-mixed-terminal-output-as-lines-e8158e85/
[aliases]: generated_tasks/pallets__click-register-command-aliases-without-duplicate-help-afe76453/
[source]: generated_tasks/pallets__click-inspect-resolved-parameters-by-source-402d6233/
