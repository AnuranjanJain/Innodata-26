# Validation evidence

All local runs used Click commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`, Python 3.12, and pinned pytest 8.4.2.

The complete upstream suite finished with **2,434 passed, 24 skipped, and one expected failure**. Click's upstream pytest configuration deselected 31,000 stress cases. This was separate from the curated regression suites used for the five packages. [Fresh checkout verification output](local-verifier.txt)

## Harbor container trials

Harbor 0.25.0 ran the five exported task packages in Docker 28.5.1. The nop and oracle jobs each completed five trials without errors. Every nop trial scored 0.0 and every oracle trial scored 1.0. In each job, all 379 upstream regression checks passed. The per-trial evidence records feature and regression counts, rewards, and SHA-256 digests for the corresponding package files. [Harbor results](harbor-results.json)

## Local verifier and mutation checks

The exported verifier was also run directly against clean local checkouts for all fifteen task variants.

| Task | Starting reward | Reference reward | Mistake reward | Pass-to-pass |
| --- | ---: | ---: | ---: | ---: |
| Choice whitespace | 0.0 | 1.0 | 0.5 | 110/110 on each variant |
| Scoped context object | 0.0 | 1.0 | 0.5 | 30/30 on each variant |
| Mixed output lines | 0.0 | 1.0 | 0.5 | 44/44 on each variant |
| Command aliases | 0.0 | 1.0 | 0.5 | 119/119 on each variant |
| Parameter provenance | 0.0 | 1.0 | 0.5 | 76/76 on each variant |

The CLI replayed the saved Choice whitespace package. The workspace generated a stderr line view from a fresh intent, validated it, and replayed that saved result. The [submission walkthrough](https://task-foundry-innodata.vercel.app/demo/task-foundry.mp4) shows the comparison and live run. The [recorded run](live-stderr-run.json) can also be replayed with `npm run foundry -- replay evidence/live-stderr-run.json`.

Three fault injections were checked in the CLI and browser. Each was reported as an infrastructure failure. The broken reference patch identified the reference stage and showed the Git apply rejection. The missing test dependency identified the starting repo stage and preserved the pytest collection error. The timeout identified the starting repo stage and reported the configured timeout.

A stubbed model response exercised the four independent authoring requests, usage recording, and regeneration after a malformed source edit. Provider-backed generation requires credentials for the selected model API.

## Browser checks

Chrome DevTools checked [1440 px](workspace-1440.png), [1024 px](workspace-1024.png), and [390 px](workspace-390.png). The desktop rail and evidence panel used the planned widths. Mobile used a task drawer and stacked validation beneath the task. The diff scrolled within its own panel at narrow widths. Keyboard checks covered variant-tab focus, dialog focus, and jumping from the failed assertion to the linked requirement. Browser checks also covered raw logs, active-run status, replay, and infrastructure failures.

Lighthouse snapshot accessibility scored 100 on desktop and mobile.
