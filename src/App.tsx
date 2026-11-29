import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import {
  AlertTriangle, ArrowDownToLine, Braces, Check, CheckCircle2, ChevronDown, ChevronRight, Circle,
  CircleX, CodeXml, FileCode2, FlaskConical, GitCommitHorizontal, GitFork, Layers2, ListChecks,
  Menu, Plus, RefreshCw, ScrollText, SlidersHorizontal, SquareTerminal, X,
} from "lucide-react";
import { checkId, patterns, stageLabels, variants } from "../shared/contracts.ts";
import type { Attempt, Input, Pattern, Run, RunSummary, TestResult, Variant } from "../shared/contracts.ts";

const keys = Object.keys(variants) as Variant[];
const patternIcons = { rule: SlidersHorizontal, transition: GitFork, view: Layers2 };
const prompts: Record<Pattern, string> = {
  rule: "Allow Choice to trim whitespace before matching.",
  transition: "Temporarily replace a context object in a scope.",
  view: "Expose captured stderr as lines, preserving empty lines.",
};
const finished = (stage: Run["stage"]) => stage === "failed" || stage === "validated";
const show = (value: unknown) => JSON.stringify(value, null, 2) ?? "—";

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch("/api/" + path, data === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? "The local service could not complete the request.");
  return value as T;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="modal foundry-modal" ref={ref} aria-label={title} onCancel={onClose}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      <div className="modal-box">
        <div className="modal-heading"><h2>{title}</h2><button className="icon-btn" aria-label="Close dialog" onClick={onClose}><X size={19} /></button></div>
        {children}
      </div>
    </dialog>
  );
}

function Status({ status, label }: { status: "pass" | "fail" | "error" | "skip" | "pending"; label?: string }) {
  const Icon = { pass: CheckCircle2, fail: CircleX, error: AlertTriangle, skip: Circle, pending: RefreshCw }[status];
  return <span className={`test-status ${status}`}><Icon size={14} aria-hidden="true" />{label ?? { pass: "Pass", fail: "Fail", error: "Error", skip: "Skipped", pending: "Running" }[status]}</span>;
}

function Diff({ patch, variant }: { patch?: string; variant: Variant }) {
  if (!patch) return (
    <div className="diff-placeholder">
      <GitCommitHorizontal size={26} />
      <strong>{variant === "base" ? "Pinned starting commit" : "Patch will appear here"}</strong>
      <span>{variant === "base" ? "This variant runs with the original source files." : "The runner is preparing this variant."}</span>
    </div>
  );
  const lines = patch.trimEnd().split("\n");
  const path = lines.find((line) => line.startsWith("+++ b/"))?.slice(6) ?? "Source patch";
  let left = 0;
  let right = 0;
  const rendered = lines.flatMap((line, index) => {
    if (line.startsWith("@@")) {
      const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (hunk) {
        left = Number(hunk[1]);
        right = Number(hunk[2]);
      }
      return [<div key={index} className="line hunk"><span /><span /><code>{line}</code></div>];
    }
    if (!left && !right) return [];
    const type = line[0] === "+" ? "added" : line[0] === "-" ? "removed" : "context";
    const oldNumber = type !== "added" ? left++ : "";
    const newNumber = type !== "removed" ? right++ : "";
    return [<div key={index} className={`line ${type}`}><span aria-hidden="true">{oldNumber}</span><span aria-hidden="true">{newNumber}</span><code>{line || " "}</code></div>];
  });
  return <div className="source-diff">
    <div className="file"><FileCode2 size={15} /> <code>{path}</code>
      <span className="delta"><b>+{lines.filter((line) => /^\+[^+]/.test(line)).length}</b><b>−{lines.filter((line) => /^-[^-]/.test(line)).length}</b></span>
    </div>
    <div className="diff-scroll" tabIndex={0} aria-label="Unified source diff">{rendered}</div>
  </div>;
}

export default function App() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [run, setRun] = useState<Run>();
  const [model, setModel] = useState<string | null>(null);
  const [variant, setVariant] = useState<Variant>("mistake");
  const [attemptNumber, setAttemptNumber] = useState<number>();
  const [selectedCheck, setSelectedCheck] = useState<string>();
  const [requirement, setRequirement] = useState<string>();
  const [dialog, setDialog] = useState<"generate" | "logs">();
  const [drawer, setDrawer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pattern, setPattern] = useState<Pattern>("rule");
  const [intent, setIntent] = useState("");

  useEffect(() => {
    let live = true;
    const refresh = async () => {
      try {
        const rows = await api<RunSummary[]>("runs");
        if (!live) return;
        setRuns(rows);
        setSelected((current) => current || rows[0]?.id || "");
        setError("");
      } catch (cause) {
        if (live) setError((cause as Error).message);
      } finally {
        if (live) setLoading(false);
      }
    };
    void refresh();
    void api<{ model: string | null }>("config").then((config) => { if (live) setModel(config.model); }).catch(() => {});
    const timer = setInterval(refresh, 1800);
    return () => { live = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!selected) return;
    let live = true;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const next = await api<Run>("runs/" + selected);
        if (!live) return;
        setRun(next);
        if (!finished(next.stage)) timer = window.setTimeout(poll, 550);
      } catch (cause) {
        if (!live) return;
        setError((cause as Error).message);
        timer = window.setTimeout(poll, 1200);
      }
    };
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, [selected]);

  const current = run?.id === selected ? run : undefined;
  const attempt = current?.attempts.find((item) => item.number === attemptNumber) ?? current?.attempts.at(-1);
  const task = attempt?.task;
  const result = attempt?.results[variant];
  const marks = result?.tests.filter((test) => test.suite === "feature") ?? [];
  const regression = result?.tests.filter((test) => test.suite === "regression") ?? [];
  const defaultCheck = marks.find((test) => test.status === "fail")?.id;
  const activeCheck = selectedCheck ?? defaultCheck;
  const activeRequirement = requirement ?? task?.checks.find((check) => checkId(check.name) === activeCheck)?.requirement;
  const activeRuns = runs.filter((item) => !finished(item.stage));

  function select(id: string) {
    setSelected(id);
    setVariant("mistake");
    setAttemptNumber(undefined);
    setSelectedCheck(undefined);
    setRequirement(undefined);
    setDrawer(false);
  }
  function selectVariant(next: Variant) {
    setVariant(next);
    setSelectedCheck(undefined);
    setRequirement(undefined);
  }
  function moveTab(event: KeyboardEvent<HTMLButtonElement>, key: Variant) {
    let index = keys.indexOf(key);
    if (event.key === "ArrowRight") index = (index + 1) % keys.length;
    else if (event.key === "ArrowLeft") index = (index + keys.length - 1) % keys.length;
    else if (event.key === "Home") index = 0;
    else if (event.key === "End") index = keys.length - 1;
    else return;
    event.preventDefault();
    selectVariant(keys[index]);
    document.getElementById("tab-" + keys[index])?.focus();
  }
  async function submit(data: Input | { replayId: string }) {
    setSubmitting(true);
    setSubmitError("");
    try {
      const next = await api<Run>("runs", data);
      setRun(next);
      select(next.id);
      setRuns((items) => [{ id: next.id, input: next.input, title: next.input.intent, stage: next.stage, mode: next.mode, createdAt: next.createdAt }, ...items]);
      setDialog(undefined);
      if ("pattern" in data) setIntent("");
    } catch (cause) {
      const message = (cause as Error).message;
      if ("pattern" in data) setSubmitError(message);
      else setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  function rail() {
    const render = (item: RunSummary) => {
      const Icon = patternIcons[item.input.pattern];
      return <button key={item.id} className={`task-link ${selected === item.id ? "selected" : ""}`}
        aria-current={selected === item.id ? "true" : undefined} onClick={() => select(item.id)}>
        <span className="task-icon"><Icon size={17} /></span>
        <span className="task-label"><strong>{item.title}</strong><small>{patterns[item.input.pattern].label}</small></span>
        {item.stage === "validated" ? <Check size={15} className="pass-mark" aria-label="Validated" />
          : item.stage === "failed" ? <AlertTriangle size={15} className="fail-mark" aria-label="Failed" />
          : <RefreshCw size={15} className="running-mark" aria-label={stageLabels[item.stage]} />}
      </button>;
    };
    const samples = runs.filter((item) => item.mode === "sample");
    const history = runs.filter((item) => item.mode !== "sample");
    return <>
      <div className="repo-card"><GitFork size={17} /><div><strong>pallets / click</strong><small>Click 8.5.1</small></div></div>
      <nav aria-label="Runs">
        {!!samples.length && <><h2>Sample tasks</h2>{samples.map(render)}</>}
        <h2>Run history</h2>
        {history.length ? history.map(render) : <p className="rail-empty">Generated and replayed tasks appear here.</p>}
      </nav>
      <div className="rail-footer"><SquareTerminal size={16} /><span>Local workspace</span>{activeRuns.length > 0 && <span className="queue-count">{activeRuns.length} active</span>}</div>
    </>;
  }

  function testCard(test: TestResult) {
    const mapping = task?.checks.find((check) => checkId(check.name) === test.id);
    const expanded = activeCheck === test.id;
    return <div className={`test-card ${expanded ? "expanded" : ""} ${test.status}`} key={test.id}>
      <button className="test-button" aria-expanded={expanded} onClick={() => {
        setSelectedCheck(expanded ? "" : test.id);
        setRequirement(expanded ? undefined : mapping?.requirement);
      }}>
        <Status status={test.status} />
        <strong>{mapping?.title ?? test.id.split("::").at(-1)}</strong>
        {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>
      {expanded && <div className="test-detail">
        <code className="test-name">{test.id.split("::").at(-1)}</code>
        {mapping && <button className="text-link" onClick={() => {
          setRequirement(mapping.requirement);
          const target = document.getElementById(mapping.requirement);
          target?.focus({ preventScroll: true });
          target?.scrollIntoView({ block: "nearest" });
        }}><ListChecks size={14} /> {mapping.requirement}</button>}
        {Object.hasOwn(test, "expected") && <div className="values">
          <div><span>Expected</span><pre>{show(test.expected)}</pre></div>
          <div><span>Actual</span><pre>{show(test.actual)}</pre></div>
        </div>}
        {test.message && !Object.hasOwn(test, "expected") && <pre className="test-message">{test.message}</pre>}
      </div>}
    </div>;
  }

  const launch = (event: FormEvent) => { event.preventDefault(); void submit({ pattern, intent }); };
  return <>
    <header className="topbar">
      <div className="brand">
        <button className="icon-btn mobile-menu" aria-label="Open tasks" onClick={() => setDrawer(true)}><Menu size={21} /></button>
        <div className="brand-icon"><CodeXml size={22} strokeWidth={2.4} /></div>
        <strong>Task Foundry</strong>
      </div>
      <div className="header-right">
        <span className="header-context">Innodata <span>/</span> Track 1</span>
        <button className="btn btn-primary primary" onClick={() => { setSubmitError(""); setDialog("generate"); }}><Plus size={17} /> Generate task</button>
      </div>
    </header>
    <div className="workspace">
      <aside className="rail">{rail()}</aside>
      <main className="central">
        {error && <div className="notice error" role="alert"><AlertTriangle size={17} /><span>{error}</span><button className="icon-btn" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}
        {!current && <div className="blank" role="status">{loading || selected ? "Loading review workspace…" : "Generate a task to begin reviewing evidence."}</div>}
        {current && <>
          <div className="task-header">
            <div className="task-meta"><span><GitCommitHorizontal size={15} /> <code>{current.commit.slice(0, 7)}</code></span><span className="mode">{current.mode === "sample" ? "Sample task" : current.mode === "guided" ? "Guided generation" : current.mode === "model" ? "Model generation" : "Replay"}</span></div>
            <h1>{task?.title ?? current.input.intent}</h1>
            {task && <p>{task.summary}</p>}
            <div className="task-actions">
              {current.stage === "validated" && <>
                <Status status="pass" label="Validated" />
                <button className="btn text-btn" disabled={submitting} onClick={() => void submit({ replayId: current.id })}><RefreshCw size={15} /> Replay</button>
                <a className="btn text-btn" href={`/api/runs/${current.id}/export`}><ArrowDownToLine size={15} /> Export</a>
              </>}
              {!finished(current.stage) && <span className="notice pending" role="status"><RefreshCw size={16} />{stageLabels[current.stage]}{attempt && attempt.number > 1 ? ` · Attempt ${attempt.number}` : ""}</span>}
            </div>
          </div>
          {current.attempts.length > 1 && <div className="attempt-picker">
            <label htmlFor="attempt">Attempt</label>
            <select id="attempt" className="select" value={attempt?.number} onChange={(event) => {
              setAttemptNumber(Number(event.target.value));
              selectVariant("mistake");
            }}>{current.attempts.map((item: Attempt) => <option key={item.number} value={item.number}>{item.number}{item.failure ? " · Failed" : ""}</option>)}</select>
          </div>}
          {attempt?.failure && <div className="notice error run-error" role="status">
            <AlertTriangle size={19} /><div><strong>{attempt.failure.kind === "infrastructure" ? "Infrastructure error" : "Validation failed"} · {stageLabels[attempt.failure.stage]}</strong>
              <p>{attempt.failure.message}</p></div>
          </div>}
          {task && <>
            <section className="requirements" aria-labelledby="reqs-heading">
              <div className="section-heading"><ListChecks size={18} /><h2 id="reqs-heading">Requirements</h2><span>{task.checks.length} checks linked</span></div>
              <div className="req-list">{task.requirements.map((req) => <article id={req.id} tabIndex={-1} key={req.id}
                className={`req ${activeRequirement === req.id ? "active" : ""}`}>
                <div className="req-head"><code>{req.id}</code><h3>{req.title}</h3>{activeRequirement === req.id && <span className="req-active">Linked test</span>}</div>
                <p>{req.description}</p>
              </article>)}</div>
            </section>
            <section className="comparison" aria-labelledby="comparison-heading">
              <div className="section-heading"><Braces size={18} /><h2 id="comparison-heading">Source comparison</h2></div>
              <div className="variant-tabs" role="tablist" aria-label="Source variant">
                {keys.map((key) => <button key={key} role="tab" id={"tab-" + key} aria-selected={variant === key}
                  aria-controls="comparison-panel" tabIndex={variant === key ? 0 : -1}
                  onKeyDown={(event) => moveTab(event, key)} onClick={() => selectVariant(key)}>{variants[key]}</button>)}
              </div>
              <div role="tabpanel" id="comparison-panel" aria-labelledby={"tab-" + variant}>
                <Diff variant={variant} patch={variant === "base" ? undefined : task.patches[variant]} />
              </div>
            </section>
          </>}
        </>}
      </main>
      <aside className="evidence" aria-labelledby="evidence-heading">
        <div className="evidence-heading"><FlaskConical size={19} /><h2 id="evidence-heading">Validation</h2>
          <button className="btn text-btn logs-btn" disabled={!result?.logs && !attempt?.failure} onClick={() => setDialog("logs")}><ScrollText size={15} /> Logs</button></div>
        {current && <div className="evidence-body">
          <div className="evidence-summary">
            <span className="eyebrow">Selected variant</span>
            <h3>{variants[variant]}</h3>
            {result ? <div className="status-row">
              {result.error ? <Status status="error" label="Infrastructure error" /> : <>
                <Status status="pass" label={`${result.tests.filter((test) => test.status === "pass").length} passed`} />
                {!!result.tests.filter((test) => test.status === "fail").length && <Status status="fail" label={`${result.tests.filter((test) => test.status === "fail").length} failed`} />}
              </>}
            </div> : <p className="muted">{finished(current.stage) ? "No results for this variant." : "Awaiting results."}</p>}
          </div>
          <section className="tests" aria-label="Feature tests">
            <div className="tests-heading"><h3>Feature tests</h3><span>{marks.length}</span></div>
            {marks.length ? marks.map(testCard) : <p className="muted">No feature tests recorded yet.</p>}
          </section>
          {regression.length > 0 && <details className="regression"><summary><ChevronRight size={16} /><strong>Regression tests</strong><span>{regression.length}</span></summary>
            {regression.map((test) => <div className="reg-row" key={test.id}><Status status={test.status} /><code>{test.id.split("::").at(-1)}</code></div>)}
          </details>}
          {result && <p className="duration"><GitCommitHorizontal size={14} /> {(result.durationMs / 1000).toFixed(2)} s <span>·</span> isolated checkout</p>}
        </div>}
      </aside>
    </div>
    {drawer && <Modal title="Tasks" onClose={() => setDrawer(false)}><div className="drawer-rail">{rail()}</div></Modal>}
    {dialog === "generate" && <Modal title="Generate task" onClose={() => setDialog(undefined)}>
      <form className="generator-form" onSubmit={launch}>
        <label htmlFor="pattern">Behavior pattern</label>
        <select className="select" id="pattern" value={pattern} onChange={(event) => setPattern(event.target.value as Pattern)}>
          {Object.entries(patterns).map(([id, value]) => <option key={id} value={id}>{value.label}</option>)}
        </select>
        <small>{patterns[pattern].area}</small>
        <label htmlFor="intent">Feature intent</label>
        <textarea className="textarea" id="intent" required minLength={8} maxLength={600} value={intent}
          onChange={(event) => setIntent(event.target.value)} placeholder={prompts[pattern]} />
        <button type="button" className="text-link example-link" onClick={() => setIntent(prompts[pattern])}>Use example</button>
        <p className="muted">{model ? `Model · ${model}` : "Guided mode uses templates grounded in Click."}</p>
        {submitError && <div className="notice error" role="alert"><AlertTriangle size={16} />{submitError}</div>}
        <div className="modal-actions"><button type="button" className="btn text-btn" onClick={() => setDialog(undefined)}>Cancel</button>
          <button type="submit" className="btn btn-primary primary" disabled={submitting}><Plus size={17} />{submitting ? "Queuing…" : "Generate task"}</button></div>
      </form>
    </Modal>}
    {dialog === "logs" && <Modal title={`${variants[variant]} · Logs`} onClose={() => setDialog(undefined)}>
      <pre className="raw-logs" tabIndex={0}>{result?.logs || attempt?.failure?.message}</pre>
    </Modal>}
  </>;
}
