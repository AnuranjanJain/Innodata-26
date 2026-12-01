import { Fragment, useMemo, useState } from "react";
import {
  ArrowDownToLine, Clipboard, Code2, FileText, ListFilter, Search, Terminal as TerminalIcon, WrapText,
} from "lucide-react";
import { stageLabels, variants } from "../shared/contracts.ts";
import type { Run, RunSummary, Variant } from "../shared/contracts.ts";
import { finished, RunStatus, Status } from "./ui.tsx";

type Filter = "all" | "passed" | "errors";
const filters: Record<Filter, string> = { all: "All output", passed: "Passed", errors: "Errors" };
const totals = /\b(\d+\s+(?:passed|failed|errors?|skipped|warnings?))\b/gi;
const progress = /^([.FE sxX]+)(\s*\[\s*\d+%\])$/;
const ansi = /\x1b\[[0-?]*[ -/]*[@-~]/g;

function parseLine(text: string, number: number) {
  const symbols = progress.exec(text)?.[1];
  const passed = /\b\d+\s+passed\b/i.test(text) || /^PASSED\b/.test(text) || Boolean(symbols?.includes("."));
  const error = /^(?:\s*E\s+|FAILED\b|ERROR\b|Traceback\b)|\b(?:\d+\s+(?:failed|errors?)|FAILURES|ERRORS|infrastructure error|timed out|patch failed)\b/i.test(text) ||
    Boolean(symbols && /[FE]/.test(symbols));
  const section = /^\[(?:regression|feature)\]$/.test(text);
  return { text, number, passed, error, section };
}

function formatLine(text: string, plain: boolean) {
  if (plain) return text || " ";
  const parts = progress.exec(text);
  if (parts) {
    return <>{parts[1].split(/([FE]+|\.+)/g).map((part, index) =>
      <span className={/^[FE]+$/.test(part) ? "log-red" : /^\.+$/.test(part) ? "log-green" : undefined} key={index}>{part}</span>
    )}{parts[2]}</>;
  }
  return text.split(totals).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part || (!text && " ")}</Fragment>;
    const tone = /passed/i.test(part) ? "log-green" : /failed|error/i.test(part) ? "log-red" : "log-amber";
    return <strong className={tone} key={index}>{part}</strong>;
  });
}

export default function TerminalView({ run, runs, variant, attemptNumber, onRun, onVariant, onAttempt, onReview, onCopy }: {
  run: Run; runs: RunSummary[]; variant: Variant; attemptNumber?: number;
  onRun: (value: string) => void; onVariant: (value: Variant) => void; onAttempt: (value: number) => void;
  onReview: () => void; onCopy: (value: string, message: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [plain, setPlain] = useState(false);
  const [wrap, setWrap] = useState(false);
  const attempt = run.attempts.find((entry) => entry.number === attemptNumber) ?? run.attempts.at(-1);
  const result = attempt?.results[variant];
  const variantFailure = !result?.logs && attempt?.failure ? attempt.failure : undefined;
  const failureOnly = Boolean(variantFailure);
  const output = result?.logs || variantFailure?.message || "";
  const isPending = !finished(run.stage);
  const lines = useMemo(() => output ? output.replace(ansi, "").split("\n").map((line, index) => {
    const entry = parseLine(line, index + 1);
    return failureOnly ? { ...entry, error: true } : entry;
  }) : [], [output, failureOnly]);
  const term = query.trim().toLowerCase();
  const shown = lines.filter((line) => (!term || line.text.toLowerCase().includes(term)) &&
    (filter === "all" || (filter === "passed" ? line.passed : line.error)));
  const passed = result?.tests.filter((test) => test.status === "pass").length ?? 0;
  const failed = result?.tests.filter((test) => test.status === "fail").length ?? 0;

  function download() {
    const url = URL.createObjectURL(new Blob([output], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `foundry-${run.id}-${variant}.log`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section className="terminal-page enter" aria-labelledby="terminal-heading">
    <header className="terminal-header">
      <div>
        <div className="workbench-kicker"><TerminalIcon size={15} /> Run output</div>
        <h1 id="terminal-heading">Terminal</h1>
        <p>{attempt?.task?.title ?? run.input.intent}</p>
      </div>
      <button className="action" onClick={onReview}><Code2 size={17} /> Review task</button>
    </header>
    <div className="terminal-selectors" aria-label="Select run output">
      <label>Run<select value={run.id} onChange={(event) => onRun(event.target.value)}>
        {!runs.some((item) => item.id === run.id) && <option value={run.id}>{attempt?.task?.title ?? run.input.intent}</option>}
        {runs.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.mode === "sample" ? "Sample" : item.id.slice(0, 8)}</option>)}
      </select></label>
      <label>Variant<select value={variant} onChange={(event) => onVariant(event.target.value as Variant)}>
        {(Object.keys(variants) as Variant[]).map((key) => <option key={key} value={key}>{variants[key]}</option>)}
      </select></label>
      {run.attempts.length > 1 && <label>Attempt<select onChange={(event) => onAttempt(Number(event.target.value))} value={attempt?.number}>
        {run.attempts.map((entry) => <option key={entry.number} value={entry.number}>{entry.number}{entry.failure ? " · Failed" : ""}</option>)}
      </select></label>}
    </div>

    <div className="terminal-window">
      <div className="terminal-titlebar">
        <TerminalIcon size={17} /><code>foundry@local</code><span className="terminal-title-divider">/</span><code>{run.repository}</code>
        <RunStatus stage={run.stage} />
      </div>
      <div className="terminal-tools">
        <div className="terminal-filters" aria-label="Filter output">
          <ListFilter size={15} aria-hidden="true" />
          {(Object.keys(filters) as Filter[]).map((key) =>
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{filters[key]}</button>
          )}
        </div>
        <label className="terminal-search"><Search size={16} /><input type="search" aria-label="Search log output" placeholder="Find in output…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="terminal-actions">
          <button aria-label="Wrap long lines" aria-pressed={wrap} title="Wrap lines" onClick={() => setWrap(!wrap)}><WrapText size={16} /></button>
          <button aria-label="Toggle plain text" aria-pressed={plain} title="Plain text" onClick={() => setPlain(!plain)}><FileText size={16} /></button>
          <button aria-label="Copy full log" title="Copy full log" disabled={!output} onClick={() => onCopy(output, "Terminal output copied")}><Clipboard size={16} /></button>
          <button aria-label="Download full log" title="Download full log" disabled={!output} onClick={download}><ArrowDownToLine size={16} /></button>
        </div>
      </div>
      <div className="terminal-caption">
        <span>{variantFailure ? stageLabels[variantFailure.stage] : variants[variant]}</span>
        <code>{run.commit.slice(0, 7)}</code>
        {result?.error || variantFailure?.kind === "infrastructure" ? <Status status="error" label="Infrastructure output" />
          : variantFailure ? <Status status="fail" label="Validation failed" />
          : result && <div className="terminal-counts"><Status status="pass" label={`${passed} passed`} />{failed > 0 && <Status status="fail" label={`${failed} failed`} />}</div>}
      </div>
      <div className={`terminal-output${wrap ? " wrapped" : ""}`} tabIndex={0} aria-label="Terminal output">
        {shown.length ? shown.map((line) => <div key={line.number} className={`terminal-line ${!plain && line.section ? "log-section" : ""} ${!plain && line.error ? "log-error" : !plain && line.passed ? "log-pass" : ""}`}>
          <span className="terminal-line-number" aria-hidden="true">{line.number}</span>
          <code>{formatLine(line.text, plain)}</code>
        </div>) : <p className="terminal-empty" role="status">{lines.length ? "No lines match these filters." : isPending ? stageLabels[run.stage] + "…" : "No output was recorded for this variant."}</p>}
        {isPending && <div className="terminal-prompt" aria-hidden="true"><span>$</span><span className="terminal-caret" /></div>}
      </div>
      <div className="terminal-footer"><span>{shown.length} / {lines.length} lines</span><span>{plain ? "Plain text" : "pytest output"}</span></div>
    </div>
  </section>;
}
