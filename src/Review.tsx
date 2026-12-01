import { useId, useState } from "react";
import type { KeyboardEvent } from "react";
import {
  Activity, AlertTriangle, ArrowDownToLine, Braces, Bug, Check, ChevronDown, CircleCheck,
  Clipboard, FileCode2, FlaskConical, GitCommitHorizontal, Link, ListChecks, LoaderCircle,
  RefreshCw, Table2, Terminal,
} from "lucide-react";
import { checkId, patterns, stageLabels, variants } from "../shared/contracts.ts";
import type { Run, Stage, Task, TestResult, Variant, VariantResult } from "../shared/contracts.ts";
import { finished, modeLabels, RunStatus, Status } from "./ui.tsx";

const keys = Object.keys(variants) as Variant[];
const variantIcons = { base: GitCommitHorizontal, reference: CircleCheck, mistake: Bug };
const journey: Stage[] = ["queued", "context", "requirements", "authoring", "mutation", "patches", "base", "reference", "mistake", "validated"];
const phases = [
  { label: "Draft requirements", first: 0, last: 2 },
  { label: "Prepare patches", first: 3, last: 5 },
  { label: "Validate variants", first: 6, last: 8 },
];

function Pipeline({ stage, failure }: { stage: Stage; failure?: Stage }) {
  const current = Math.max(0, journey.indexOf(stage === "failed" && failure ? failure : stage));
  return <section className="pipeline review-card" aria-label="Run progress">
    <div className="card-heading"><Activity size={18} /><h2>Run progress</h2><RunStatus stage={stage} /></div>
    <div className="pipeline-track"><div style={{ width: `${current / (journey.length - 1) * 100}%` }} /></div>
    <ol className="pipeline-steps">
      {phases.map((phase) => {
        const state = current > phase.last ? "done" : current >= phase.first ? stage === "failed" ? "error" : "active" : "waiting";
        return <li className={state} key={phase.label}>
          {state === "done" ? <Check size={15} /> : state === "error" ? <AlertTriangle size={15} /> : state === "active" ? <LoaderCircle className="spin" size={15} /> : <span className="step-dot" />}
          <span>{phase.label}</span>
        </li>;
      })}
    </ol>
  </section>;
}

function Diff({ patch, baseline, onCopy }: {
  patch?: string; baseline: boolean; onCopy: (value: string, message: string) => void;
}) {
  const [changesOnly, setChangesOnly] = useState(false);
  if (!patch) return <div className="diff-placeholder">
    <GitCommitHorizontal size={26} />
    <strong>{baseline ? "Pinned starting commit" : "Patch pending"}</strong>
    <span>{baseline ? "This variant uses the original source files." : "This run has no patch for the selected variant yet."}</span>
  </div>;

  const lines = patch.trimEnd().split("\n");
  const path = lines.find((line) => line.startsWith("+++ b/"))?.slice(6) ?? "Source patch";
  let inHunk = false;
  let left = 0;
  let right = 0;
  let added = 0;
  let removed = 0;
  const rendered = lines.flatMap((line, index) => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      inHunk = true;
      left = Number(hunk[1]);
      right = Number(hunk[2]);
      return [<div key={index} className="diff-line hunk"><span /><span /><code>{line}</code></div>];
    }
    if (!inHunk || line.startsWith("\\")) return [];
    const type = line[0] === "+" ? "added" : line[0] === "-" ? "removed" : "context";
    const oldNumber = type !== "added" ? left++ : "";
    const newNumber = type !== "removed" ? right++ : "";
    if (type === "added") added++;
    if (type === "removed") removed++;
    if (changesOnly && type === "context") return [];
    return [<div key={index} className={`diff-line ${type}`}><span aria-hidden="true">{oldNumber}</span><span aria-hidden="true">{newNumber}</span><code>{line || " "}</code></div>];
  });
  return <div className="source-diff">
    <div className="file">
      <FileCode2 size={15} /><code>{path}</code>
      <span className="delta"><b>+{added}</b><b>−{removed}</b></span>
      <label className="diff-filter"><input type="checkbox" checked={changesOnly} onChange={(event) => setChangesOnly(event.target.checked)} /> Changes only</label>
      <button className="icon-btn" onClick={() => onCopy(patch, "Patch copied")} aria-label="Copy patch" title="Copy patch"><Clipboard size={16} /></button>
    </div>
    <div className="diff-scroll" tabIndex={0} aria-label="Unified diff">{rendered}</div>
  </div>;
}

function VariantTabs({ variant, results, onChange }: {
  variant: Variant; results?: Partial<Record<Variant, VariantResult>>; onChange: (value: Variant) => void;
}) {
  function moveTab(event: KeyboardEvent<HTMLButtonElement>, key: Variant) {
    let index = keys.indexOf(key);
    if (event.key === "ArrowRight") index = (index + 1) % keys.length;
    else if (event.key === "ArrowLeft") index = (index + keys.length - 1) % keys.length;
    else if (event.key === "Home") index = 0;
    else if (event.key === "End") index = keys.length - 1;
    else return;
    event.preventDefault();
    onChange(keys[index]);
    document.getElementById("tab-" + keys[index])?.focus();
  }
  return <div className="variant-tabs" role="tablist" aria-label="Source variant">
    {keys.map((key) => {
      const Icon = variantIcons[key];
      const result = results?.[key];
      const failed = result?.tests.filter((test) => test.status === "fail").length ?? 0;
      const skipped = result?.tests.filter((test) => test.status === "skip").length ?? 0;
      const detail = result?.error ? "Infrastructure error" : failed ? `${failed} failed`
        : result ? skipped ? "Passed with skips" : "All checks passed" : "Awaiting results";
      return <button key={key} role="tab" id={"tab-" + key} aria-selected={variant === key}
        aria-controls="comparison-panel" tabIndex={variant === key ? 0 : -1}
        onKeyDown={(event) => moveTab(event, key)} onClick={() => onChange(key)}>
        <span className={`variant-icon ${key}`}><Icon size={18} /></span>
        <span><strong>{variants[key]}</strong><small>{detail}</small></span>
        {variant === key && <span className="variant-current" aria-hidden="true" />}
      </button>;
    })}
  </div>;
}

const valueText = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? "—";

function Evidence({ result, task, activeCheck, onSelect, onRequirement, onLogs, failure, pending }: {
  result?: VariantResult; task?: Task; activeCheck?: string;
  onSelect: (id: string) => void; onRequirement: (id: string) => void; onLogs: () => void;
  failure?: string; pending: boolean;
}) {
  const id = useId();
  const tests = result?.tests ?? [];
  const feature = tests.filter((test) => test.suite === "feature");
  const regression = tests.filter((test) => test.suite === "regression");
  const passed = tests.filter((test) => test.status === "pass").length;
  const failed = tests.filter((test) => test.status === "fail").length;
  const skipped = tests.filter((test) => test.status === "skip").length;

  function testCard(test: TestResult, index: number) {
    const mapping = task?.checks.find((check) => checkId(check.name) === test.id);
    const expanded = activeCheck === test.id;
    const testName = test.id.split("::").at(-1);
    const hasValues = Object.hasOwn(test, "expected");
    return <article className={`test-card ${expanded ? "expanded" : ""} ${test.status}`} key={test.id}>
      <button className="test-button" aria-expanded={expanded} aria-controls={`${id}-${index}`} onClick={() => onSelect(expanded ? "" : test.id)}>
        {test.status === "pass" ? <CircleCheck size={17} role="img" aria-label="Passed" /> : <Status status={test.status} />}
        <strong>{mapping?.title ?? testName}</strong>
        <ChevronDown size={15} className="disclosure-icon" />
      </button>
      <div className="test-detail" id={`${id}-${index}`} hidden={!expanded}>
        <div className="test-detail-meta">
          <code>{testName}</code>
          {mapping && <button className="text-link" onClick={() => onRequirement(mapping.requirement)}><Link size={13} />{mapping.requirement}</button>}
        </div>
        {hasValues && <div className="values">
          <div><span>Expected</span><pre>{valueText(test.expected)}</pre></div>
          <div><span>Actual</span><pre>{valueText(test.actual)}</pre></div>
        </div>}
        {test.message && !hasValues && <pre className="test-message">{test.message}</pre>}
      </div>
    </article>;
  }

  return <aside className="evidence review-card" id="validation" aria-labelledby="evidence-heading" tabIndex={-1}>
    <div className="card-heading">
      <FlaskConical size={18} /><h2 id="evidence-heading">Validation</h2>
      <button className="action small" disabled={!result?.logs && !failure && !pending} onClick={onLogs}><Terminal size={15} /> Logs</button>
    </div>
    <div className="evidence-body">
      {result ? <div className="evidence-summary">
        {result.error ? <Status status="error" label="Infrastructure error" /> : <div className="status-row">
          <Status status="pass" label={`${passed} passed`} />
          {failed > 0 && <Status status="fail" label={`${failed} failed`} />}
          {skipped > 0 && <Status status="skip" label={`${skipped} skipped`} />}
        </div>}
        <span className="duration" title="Variant duration">{(result.durationMs / 1000).toFixed(2)} s</span>
      </div> : <p className="muted evidence-empty">{pending ? "Waiting for this variant to run." : "No results for this variant."}</p>}
      {feature.length > 0 && <section className="tests" aria-label="Feature tests">
        <div className="tests-heading"><h3>Feature tests</h3><span>{feature.length}</span></div>
        {feature.map(testCard)}
      </section>}
      {regression.length > 0 && <details className="regression">
        <summary><ChevronDown size={15} /><strong>Regression tests</strong><span>{regression.length}</span></summary>
        <div className="regression-list" tabIndex={0} aria-label="Regression test results">{regression.map((test) =>
          <div className="reg-row" key={test.id}><Status status={test.status} /><code>{test.id.split("::").at(-1)}</code></div>
        )}</div>
      </details>}
    </div>
  </aside>;
}

function ValidationMatrix({ task, results, onInspect }: {
  task: Task; results?: Partial<Record<Variant, VariantResult>>; onInspect: (id: string, variant: Variant) => void;
}) {
  return <section className="review-card matrix-card" id="validation-matrix" aria-labelledby="matrix-title">
    <div className="card-heading"><Table2 size={18} /><h2 id="matrix-title">Feature-test matrix</h2></div>
    <table className="validation-matrix">
      <thead><tr><th scope="col">Check</th><th scope="col">Starting repo</th><th scope="col">Reference</th><th scope="col">Mistake</th></tr></thead>
      <tbody>{task.checks.map((check) => {
        const id = checkId(check.name);
        return <tr key={id}><th scope="row"><strong>{check.title}</strong><code>{check.requirement}</code></th>
          {keys.map((variant) => {
            const result = results?.[variant]?.tests.find((test) => test.id === id);
            return <td key={variant}>{result ? <button className="matrix-cell" onClick={() => onInspect(id, variant)}
              aria-label={`${check.title} · ${variants[variant]} · ${result.status}`}><Status status={result.status} /></button>
              : <span className="matrix-missing">—</span>}</td>;
          })}
        </tr>;
      })}</tbody>
    </table>
  </section>;
}

export default function Review({ run, variant, attemptNumber, onVariant, onAttempt, onReplay, onCopy, onLogs, submitting, canExecute }: {
  run: Run; variant: Variant; onVariant: (value: Variant) => void;
  attemptNumber?: number; onAttempt: (value: number) => void;
  onReplay: () => void; onCopy: (value: string, message: string) => void; onLogs: (attempt?: number) => void; submitting: boolean; canExecute: boolean;
}) {
  const [selection, setSelection] = useState<{ variant: Variant; id: string }>();
  const [patchKind, setPatchKind] = useState<"implementation" | "tests">("implementation");
  const attempt = run.attempts.find((item) => item.number === attemptNumber) ?? run.attempts.at(-1);
  const task = attempt?.task;
  const result = attempt?.results[variant];
  const defaultCheck = result?.tests.find((test) => test.suite === "feature" && test.status === "fail")?.id;
  const activeCheck = selection?.variant === variant ? selection.id : defaultCheck;
  const activeRequirement = task?.checks.find((check) => checkId(check.name) === activeCheck)?.requirement;
  const patch = patchKind === "tests" ? task?.patches.tests : variant !== "base" ? task?.patches[variant] : undefined;
  const pending = !finished(run.stage);
  const failure = attempt?.failure;

  function jumpToRequirement(id: string) {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }

  function copyReviewLink() {
    const url = new URL(window.location.href);
    url.searchParams.set("run", run.id);
    url.searchParams.set("variant", variant);
    url.hash = "";
    onCopy(url.href, "Review link copied");
  }

  return <div className="review enter">
    <header className="review-header">
      <div className="review-meta"><span className="mode-pill">{modeLabels[run.mode]}</span><span>{patterns[run.input.pattern].label}</span></div>
      <div className="review-title"><h1>{task?.title ?? run.input.intent}</h1><RunStatus stage={run.stage} /></div>
      {task && <p>{task.summary}</p>}
      <div className="review-utilities">
        <span className="commit-meta"><GitCommitHorizontal size={16} /> <code title={run.commit}>{run.commit.slice(0, 7)}</code></span>
        <button className="action small" onClick={copyReviewLink} title="Copy review link"><Link size={15} /><span>Copy link</span></button>
        {task && <a className="action small" href="#validation-matrix"><Table2 size={15} /> Test matrix</a>}
        {run.stage === "validated" && <>
          {canExecute && <button className="action small" disabled={submitting} onClick={onReplay}><RefreshCw size={15} /> Replay</button>}
          <a className="action small" href={`/api/runs/${run.id}/export`} download><ArrowDownToLine size={15} /> Export</a>
        </>}
        {(task || failure) && <a className="action small validation-jump" href="#validation"><FlaskConical size={15} /> Validation</a>}
        {run.attempts.length > 1 && <label className="attempt-picker">Attempt
          <select value={attempt?.number} onChange={(event) => { onAttempt(Number(event.target.value)); setSelection(undefined); }}>
            {run.attempts.map((item) => <option value={item.number} key={item.number}>{item.number}{item.failure ? " · Failed" : ""}</option>)}
          </select>
        </label>}
      </div>
    </header>

    {(pending || !task && failure) && <Pipeline stage={run.stage} failure={failure?.stage} />}
    {failure && <div className="notice error run-error" role="status">
      <AlertTriangle size={19} /><div><strong>{failure.kind === "infrastructure" ? "Infrastructure error" : "Validation failed"} · {stageLabels[failure.stage]}</strong><p>{failure.message}</p></div>
    </div>}

    {(task || failure) && <>
      <VariantTabs variant={variant} results={attempt?.results} onChange={(next) => { setSelection(undefined); onVariant(next); }} />
      <div className="review-grid" id="comparison-panel" role="tabpanel" aria-labelledby={"tab-" + variant}>
        <div className="review-main">
          {task && <>
            <section className="review-card requirements" aria-labelledby="reqs-heading">
              <div className="card-heading"><ListChecks size={18} /><h2 id="reqs-heading">Requirements</h2><span className="section-meta">{task.checks.length} linked checks</span></div>
              <div className="req-list">{task.requirements.map((req) =>
                <article id={req.id} tabIndex={-1} key={req.id} className={`req ${activeRequirement === req.id ? "active" : ""}`}>
                  <div className="req-head"><code>{req.id}</code><h3>{req.title}</h3>{activeRequirement === req.id && <span className="req-active"><Link size={12} /> Linked test</span>}</div>
                  <p>{req.description}</p>
                </article>
              )}</div>
            </section>
            <section className="review-card comparison" aria-labelledby="comparison-heading">
              <div className="card-heading"><Braces size={18} /><h2 id="comparison-heading">Code changes</h2></div>
              <div className="patch-switch" aria-label="Patch type">
                <button aria-pressed={patchKind === "implementation"} onClick={() => setPatchKind("implementation")}>Implementation</button>
                <button aria-pressed={patchKind === "tests"} onClick={() => setPatchKind("tests")}>Feature tests</button>
              </div>
              <div className="diff-panel" key={patchKind + variant + (attempt?.number ?? 0)}>
                <Diff patch={patch} baseline={patchKind === "implementation" && variant === "base"} onCopy={onCopy} />
              </div>
            </section>
          </>}
        </div>
        <Evidence result={result} task={task} activeCheck={activeCheck}
          onSelect={(id) => setSelection({ id, variant })} onRequirement={jumpToRequirement}
          onLogs={() => onLogs(attempt?.number)} pending={pending} failure={failure?.message} />
      </div>
      {task && <ValidationMatrix task={task} results={attempt?.results} onInspect={(id, next) => {
        onVariant(next);
        setSelection({ id, variant: next });
        const panel = document.getElementById("validation");
        panel?.focus({ preventScroll: true });
        panel?.scrollIntoView({ block: "start" });
      }} />}
    </>}

  </div>;
}
