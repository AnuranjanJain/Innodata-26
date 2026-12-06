# Task Foundry · Track 1 technical report

Task Foundry generates feature-development evaluations for [Pallets Click 8.5.1](https://github.com/pallets/click/commit/cf19179e8e2fd54c601378cec9e0d21bb12b6fb1). The pipeline and reviewer live in this project. Each evaluation task starts from the actual Python Click repository at the full commit recorded in its `task.toml`.

## How the factory works

A local Git adapter exposes source regions and related upstream regression tests for each workflow. A structured intent becomes requirements with stable IDs, feature tests, a reference patch, and one deliberate mistake. The runner applies each source variant in a fresh checkout and validates the feature and regression suites independently. It records test outcomes, assertion values, raw logs, and any infrastructure failure in an auditable manifest.

The five guided templates generate all exported files through the same runner. The templates and their checks were authored in code. Packages and grading results are generated artifacts. Optional provider-backed generation makes separate requests for requirements, tests, reference edits, and the deliberate mistake. That integration was exercised with stubbed model responses. The submitted packages use guided templates with zero inference calls. Codex assisted with implementation and documentation.

## How the tasks vary

| Workflow | User-facing capability | Deliberate mistake |
| --- | --- | --- |
| Choice normalization | Opt into trimming surrounding whitespace during CLI choice matching | Trims spaces while leaving tabs |
| Context lifecycle | Replace a context object temporarily and restore nested state | Restores only on normal exit |
| Result streams | Expose captured output as ordered lines | Drops interior blank lines |
| Group dispatch | Register alternate command tokens without adding duplicate help entries | Registers the alias as a separate displayed command |
| Parameter provenance | Query resolved command parameters by their recorded source | Discards false, zero, and None values |

The five tasks vary input normalization, state restoration, output representation, command dispatch, and parameter introspection. The regression slices come from the relevant Click modules. The full upstream test suite is checked separately at the pinned commit.

## Evidence and environment

Each exported package includes a pinned Dockerfile, a reference patch, an instruction document, and pytest-based fail-to-pass and pass-to-pass checks in Harbor format. Harbor 0.25.0 and Docker 28.5.1 ran all five packages with each official agent. Every nop trial earned 0.0 and every oracle trial earned 1.0, with 379 upstream regression checks passing in each job. The local runner additionally validated a deliberately broken patch for every task. [Validation evidence](https://github.com/AnuranjanJain/Innodata-26/blob/main/evidence/README.md)

Reusable components include Click, pytest, Harbor 0.25.x, Docker, Node.js, TypeScript, React, Vite, Tailwind CSS, daisyUI, and Vercel. React is used for the evidence viewer. The tasks themselves execute in Python on Click.

[Official Track 1 guide](https://docs.google.com/document/d/1dk_C057AJFQsL5UzmNZ1YoQB7AWSml7go0NUrX-UrCM/edit) · [Walkthrough video](https://task-foundry-innodata.vercel.app/demo/task-foundry.mp4)
