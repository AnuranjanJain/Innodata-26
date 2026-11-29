# Task Foundry

Task Foundry generates and reviews feature-development tasks on [Pallets Click 8.5.1](https://github.com/pallets/click/commit/cf19179e8e2fd54c601378cec9e0d21bb12b6fb1). It opens on a choice-matching mistake. The failing test shows the expected choice, the rejection that occurred, and the requirement that specifies the behavior.

## Run locally

Requires Node.js 22.18 or newer, Git, Python 3.12, and tar. Docker is required for model-authored code and for Harbor.

```sh
npm ci
mkdir -p .foundry
git clone --depth 1 --branch 8.5.1 https://github.com/pallets/click.git .foundry/click
python3.12 -m venv .venv
.venv/bin/python -m pip install -r harness/requirements.txt
npm run dev
```

Open [the local workspace](http://127.0.0.1:5173). The saved examples can be reviewed immediately. For a production build, run `npm run build` followed by `npm start`.

- Select a variant to see its code and test results. The failing test links back to the affected requirement. **Logs** opens the recorded runner output.
- Select **Generate task**, pick **Add a derived view**, and enter “Expose captured stderr as lines, preserving empty lines.” This produces a fresh package for stderr. The bundled view covers mixed terminal output.
- Select **Replay** to validate all three variants again from clean checkouts. Select **Export** to download the validated Harbor task directory as a compressed archive.

The no-credential path supports the three bundled behaviors and a choice of stream for the derived view. Configure model generation to author other features within the adapter’s three Click workflows.

## Model generation

Add the organizer-provided values to a local `.env` file. The URL accepts OpenAI-compatible chat completions.

```dotenv
FOUNDRY_MODEL=provider/model-id
FOUNDRY_MODEL_KEY=your-team-key
FOUNDRY_MODEL_URL=https://openrouter.ai/api/v1/chat/completions
```

```sh
docker build -t task-foundry-click:8.5.1 harness
npm run dev
```

The model receives the feature intent and excerpts from Click source and upstream tests. It drafts requirements with stable IDs first. Two separate requests then produce tests and reference edits from the same requirements. A fourth request makes a deliberate mistake aimed at one test. Test and implementation patches cover distinct files. The runner checks exact test IDs and expected outcomes, including a structured assertion mismatch for each intended failure.

Each variant gets a fresh detached clone at the pinned commit. Model-authored code runs in a network-disabled Docker container with only its temporary checkout writable. The guided templates use the local Python environment. Replay accepts IDs and trusted local manifests. A model replay uses Docker and needs no API key. If a model-authored package fails validation, the runner feeds the failure back to one additional generation attempt and retains the earlier evidence.

The local adapter accepts `FOUNDRY_REPO` for another checkout of the pinned commit, `FOUNDRY_PYTHON` for a Python executable with pinned dependencies, `FOUNDRY_IMAGE` for the validation image, `FOUNDRY_TIMEOUT_MS` for the per-suite timeout, and `FOUNDRY_RUNS_DIR` for the manifest directory. `PORT` defaults to 5173. The development and production servers listen on loopback.

## CLI

```sh
npm run foundry -- list
npm run foundry -- generate view "Expose captured stderr as lines, preserving empty lines."
npm run foundry -- replay samples/sample-01-rule.json --logs
npm run foundry -- export sample-01-rule generated_tasks
npm run foundry -- samples
npm run foundry -- submission
```

The UI and CLI share the runner. The API creates runs with `POST /api/runs` and polls them with `GET /api/runs` and `GET /api/runs/:id`. The `GET /api/runs/:id/export` endpoint serves validated packages. Each saved run retains its base commit, feature intent, model or template identifier, requirements, patches, test evidence, logs, and the outcome of each attempt.

## Samples and evidence

| Sample | Behavior exercised | Deliberate mistake | Upstream tests passed per variant |
| --- | --- | --- | ---: |
| Trim whitespace in choices | Opt-in token normalization while returning the original choice | Strips spaces and leaves surrounding tabs | 110 |
| Temporarily replace a context object | Scoped state and nested exception unwinding | Restores only on normal exit | 30 |
| Expose mixed terminal output as lines | Derive a list from interleaved stdout and stderr | Discards interior blank lines | 44 |

Every starting repo run failed its two feature assertions. Every reference passed both. Each deliberate mistake passed the primary behavior and failed its targeted edge case. The sample definitions were reviewed against the recorded expected and actual values. The sample packages came directly from the templates and export command, with no edits to generated artifacts.

- [Saved manifests](samples) contain the complete test evidence and logs for each sample.
- [Generated packages](generated_tasks) contain the instructions, patches, verifier, and Docker environment.
- [Pipeline run log](pipeline_run.json) records timing and model usage for the samples.
- [Validation evidence](evidence/README.md) records the grader results and browser checks.
- [Demo](evidence/demo.mp4) shows a fresh request, validation, and replay.

These samples use a public Track 1 kit mirror for the initial Harbor contract. The India event FAQ distributes its authoritative interface, repository, and access to registered teams. Registered-kit confirmation, a provider-backed generation run, and Docker/Harbor self-checks remain outstanding. [Event FAQ](https://hack2skill.com/event/innodata/?sectionid=6aee18049be15aea6703ac81) · [Mirrored Harbor interface](https://raw.githubusercontent.com/bananadonn/InnnodataHack2026/main/kit/docs/harbor_task_interface.md)
