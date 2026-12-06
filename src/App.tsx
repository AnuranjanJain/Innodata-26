import { lazy, Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity, AlertTriangle, Clipboard, CircleCheck, Command, FileStack, GitFork, History, LayoutDashboard, Layers2, LoaderCircle,
  Menu, Plus, Search, Terminal, X,
} from "lucide-react";
import { patterns, stageLabels, variants } from "../shared/contracts.ts";
import type { Input, Pattern, Run, RunSummary, Variant, WorkspaceConfig } from "../shared/contracts.ts";
import { featuredEvidence } from "../shared/preview.ts";
import type { PreviewBootstrap } from "../shared/preview.ts";
import Workbench, { FoundryMark } from "./Workbench.tsx";
import { finished, Modal, modeLabels, patternIcons, RunStatus } from "./ui.tsx";

const Review = lazy(() => import("./Review.tsx"));
const TerminalView = lazy(() => import("./Terminal.tsx"));

function readPreview() {
  const script = document.getElementById("foundry-preview");
  if (!script?.textContent) return undefined;
  try {
    return JSON.parse(script.textContent) as PreviewBootstrap;
  } catch {
    return undefined;
  }
}

function LoadingReview() {
  return <div className="skeleton-screen" role="status" aria-label="Loading review">
    <div /><div /><div /><span className="sr-only">Loading review…</span>
  </div>;
}

type Location = { screen: "home" | "review" | "history" | "terminal"; id: string; variant: Variant; attempt?: number };
const setupCommands = [
  "git clone https://github.com/AnuranjanJain/Innodata-26.git",
  "cd Innodata-26",
  "npm ci",
  "mkdir -p .foundry",
  "git clone --depth 1 --branch 8.5.1 https://github.com/pallets/click.git .foundry/click",
  "python3.12 -m venv .venv",
  ".venv/bin/python -m pip install -r harness/requirements.txt -e .foundry/click",
  "npm run dev",
].join("\n");
const prompts: Record<Pattern, string> = {
  rule: "Allow Choice to trim whitespace before matching.",
  transition: "Temporarily replace a context object in a scope.",
  view: "Expose captured stderr as lines, preserving empty lines.",
  aliases: "Add an exact command alias without adding a second command to help.",
  provenance: "Expose resolved parameters grouped by their Click parameter source.",
};

function readLocation(): Location {
  const query = new URLSearchParams(window.location.search);
  const variant = query.get("variant");
  const view = query.get("view");
  const id = query.get("run") ?? "";
  const attempt = Number(query.get("attempt"));
  return {
    screen: view === "history" || view === "terminal" || view === "review" ? view : id ? "review" : "home",
    id,
    variant: variant && Object.hasOwn(variants, variant) ? variant as Variant : "mistake",
    attempt: Number.isSafeInteger(attempt) && attempt > 0 ? attempt : undefined,
  };
}

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch("/api/" + path, data === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || value === null) throw new Error(value?.error ?? "The local runner could not complete the request.");
  return value as T;
}

function matches(run: RunSummary, query: string) {
  const term = query.trim().toLowerCase();
  return [run.title, run.input.intent, patterns[run.input.pattern].label, modeLabels[run.mode], stageLabels[run.stage], run.id]
    .some((field) => field.toLowerCase().includes(term));
}

const runDates = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function HistoryView({ runs, onOpen, loading }: { runs: RunSummary[]; onOpen: (id: string) => void; loading: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const shown = [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((run) => matches(run, query) &&
    (filter === "all" || (filter === "active" ? !finished(run.stage) : run.stage === filter)));
  return <section className="history-view enter" aria-labelledby="history-title">
    <header className="review-header"><h1 id="history-title">Run history</h1><p>Find a generated task, inspect its results, or replay a validated run.</p></header>
    <div className="history-metrics">
      <div><FileStack size={19} /><span>All runs</span><strong>{runs.length}</strong></div>
      <div><CircleCheck size={19} /><span>Validated</span><strong>{runs.filter((run) => run.stage === "validated").length}</strong></div>
      <div><Activity size={19} /><span>In progress</span><strong>{runs.filter((run) => !finished(run.stage)).length}</strong></div>
    </div>
    <div className="review-card history-card">
      <div className="history-tools">
        <label className="search-field"><Search size={17} /><input type="search" aria-label="Filter run history" placeholder="Filter runs…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <select value={filter} aria-label="Run status" onChange={(event) => setFilter(event.target.value)}>
          <option value="all">All statuses</option><option value="validated">Validated</option><option value="active">In progress</option><option value="failed">Failed</option>
        </select>
      </div>
      {shown.length ? <table className="history-table">
        <thead><tr><th scope="col">Task</th><th scope="col">Status</th><th scope="col">Created</th></tr></thead>
        <tbody>{shown.map((run) => {
          const Icon = patternIcons[run.input.pattern];
          return <tr key={run.id}>
            <td><button className="history-task" onClick={() => onOpen(run.id)}><span className="history-icon"><Icon size={17} /></span><span><strong>{run.title}</strong><small>{modeLabels[run.mode]}</small></span></button></td>
            <td><RunStatus stage={run.stage} /></td><td><time dateTime={run.createdAt}>{runDates.format(new Date(run.createdAt))}</time></td>
          </tr>;
        })}</tbody>
      </table> : <div className="empty-state"><Search size={24} /><strong>{loading ? "Loading runs…" : "No matching runs"}</strong>
        {Boolean(query || filter !== "all") && <button className="action small" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</button>}
      </div>}
    </div>
  </section>;
}

function SearchDialog({ runs, onOpen, onClose }: { runs: RunSummary[]; onOpen: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const shown = runs.filter((run) => matches(run, query));
  function search(event: FormEvent) {
    event.preventDefault();
    if (shown[0]) onOpen(shown[0].id);
  }
  return <Modal kind="search" title="Find a run" onClose={onClose}>
    <form onSubmit={search}>
      <label className="search-field"><Search size={18} /><input type="search" aria-label="Search runs" placeholder="Search by task, behavior, or status…" data-initial-focus value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </form>
    <div className="search-results">
      {shown.map((run) => {
        const Icon = patternIcons[run.input.pattern];
        return <button key={run.id} className="search-result" onClick={() => onOpen(run.id)}>
          <span className="history-icon"><Icon size={17} /></span><span><strong>{run.title}</strong><small>{modeLabels[run.mode]}</small></span><RunStatus stage={run.stage} />
        </button>;
      })}
      {!shown.length && <p className="empty-state">No matching runs.</p>}
    </div>
  </Modal>;
}

function GenerateDialog({ pattern, intent, model, busy, error, onPattern, onIntent, onSubmit, onClose }: {
  pattern: Pattern; intent: string; model?: string | null; busy: boolean; error: string;
  onPattern: (value: Pattern) => void; onIntent: (value: string) => void; onSubmit: () => void; onClose: () => void;
}) {
  return <Modal title="Generate task" onClose={onClose}>
    <form className="generator-form" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <fieldset>
        <legend>Behavior pattern</legend>
        <div className="pattern-options">{(Object.keys(patterns) as Pattern[]).map((key) => {
          const Icon = patternIcons[key];
          return <label className="pattern-option" key={key}>
            <input type="radio" name="pattern" value={key} checked={pattern === key} data-initial-focus={pattern === key || undefined}
              onChange={() => onPattern(key)} />
            <Icon size={19} /><strong>{patterns[key].label}</strong>
          </label>;
        })}</div>
        <p className="field-hint">{patterns[pattern].area}</p>
      </fieldset>
      <div className="intent-field">
        <label htmlFor="intent">Feature intent</label>
        <button type="button" className="text-link" onClick={() => onIntent(prompts[pattern])}>Use example</button>
        <textarea className="textarea" id="intent" required minLength={8} maxLength={600} value={intent}
          onChange={(event) => onIntent(event.target.value)} placeholder={prompts[pattern]} />
        <span className="character-count">{intent.length}/600</span>
      </div>
      {error && <div className="notice error" role="alert"><AlertTriangle size={17} />{error}</div>}
      <div className="modal-actions">
        <p className="mode-note"><Terminal size={16} /> {model || "Guided templates"}</p>
        <button type="button" className="action" onClick={onClose}>Cancel</button>
        <button type="submit" className="action primary" disabled={busy || intent.trim().length < 8}>{busy ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}{busy ? "Queuing…" : "Generate task"}</button>
      </div>
    </form>
  </Modal>;
}

export default function App() {
  const [bootstrap] = useState(readPreview);
  const [location, setLocation] = useState(readLocation);
  const [runs, setRuns] = useState<RunSummary[]>(() => bootstrap?.runs ?? []);
  const [run, setRun] = useState<Run>();
  const [config, setConfig] = useState<WorkspaceConfig | undefined>(bootstrap?.config);
  const [dialog, setDialog] = useState<"generate" | "search" | "drawer" | "setup">();
  const [loading, setLoading] = useState(!bootstrap);
  const [listError, setListError] = useState("");
  const [runError, setRunError] = useState("");
  const [actionError, setActionError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pattern, setPattern] = useState<Pattern>("rule");
  const [intent, setIntent] = useState("");
  const [toast, setToast] = useState("");
  const selected = location.id || runs[0]?.id || "";
  const { screen, variant } = location;
  const preview = config?.execution === "preview";
  const canExecute = config?.execution === "local";
  const current = run?.id === selected ? run : undefined;
  const active = runs.filter((item) => !finished(item.stage));

  useEffect(() => {
    const update = () => setLocation(readLocation());
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  useEffect(() => {
    if (bootstrap) return;
    let live = true;
    let recorded = false;
    let timer: number;
    const refresh = async () => {
      try {
        const rows = await api<RunSummary[]>("runs");
        if (live) { setRuns(rows); setListError(""); }
      } catch (cause) {
        if (live) setListError((cause as Error).message);
      } finally {
        if (live) {
          setLoading(false);
          if (!recorded) timer = window.setTimeout(refresh, 1600);
        }
      }
    };
    void api<WorkspaceConfig>("config").then((value) => {
      recorded = value.execution === "preview";
      if (live) setConfig(value);
    }).catch(() => {});
    void refresh();
    return () => { live = false; clearTimeout(timer); };
  }, [bootstrap]);

  useEffect(() => {
    if (!selected || screen === "history" || (screen === "home" && bootstrap)) return;
    let live = true;
    let timer: number;
    setRunError("");
    const poll = async () => {
      try {
        const next = await api<Run>("runs/" + encodeURIComponent(selected));
        if (!live) return;
        setRun(next);
        setRunError("");
        if (!finished(next.stage)) timer = window.setTimeout(poll, 500);
      } catch (cause) {
        if (!live) return;
        setRunError((cause as Error).message);
        timer = window.setTimeout(poll, 1500);
      }
    };
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, [selected, screen, bootstrap]);

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
      if (document.querySelector("dialog[open]") && dialog !== "search") return;
      event.preventDefault();
      setDialog(dialog === "search" ? undefined : "search");
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [dialog]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  function go(next: Location, replace = false) {
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    url.searchParams.delete("run");
    url.searchParams.delete("variant");
    url.searchParams.delete("attempt");
    if (next.screen !== "home" && (next.screen !== "review" || !next.id)) url.searchParams.set("view", next.screen);
    if (next.id) url.searchParams.set("run", next.id);
    if (next.variant !== "mistake") url.searchParams.set("variant", next.variant);
    if (next.attempt) url.searchParams.set("attempt", String(next.attempt));
    url.hash = "";
    if (url.href !== window.location.href) {
      if (replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
    }
    setLocation(next);
  }

  function open(id: string, nextVariant: Variant = "mistake", attempt?: number) {
    setRunError("");
    setActionError("");
    setDialog(undefined);
    go({ screen: "review", id, variant: nextVariant, attempt });
    window.scrollTo(0, 0);
  }

  function navigate(next: Location["screen"]) {
    setRunError("");
    setDialog(undefined);
    go(next === "home" ? { screen: "home", id: "", variant: "mistake" } : { ...location, screen: next });
    if (screen !== next) window.scrollTo(0, 0);
  }

  function openTerminal(id: string, nextVariant: Variant = "mistake", attempt?: number) {
    setRunError("");
    setDialog(undefined);
    go({ screen: "terminal", id, variant: nextVariant, attempt });
    if (screen !== "terminal") window.scrollTo(0, 0);
  }

  function showGenerator() {
    if (!config) return;
    setSubmitError("");
    setDialog(preview ? "setup" : "generate");
  }

  async function submit(data: Input | { replayId: string }) {
    if (!canExecute) return;
    setSubmitting(true);
    setSubmitError("");
    setActionError("");
    try {
      const next = await api<Run>("runs", data);
      setRun(next);
      open(next.id);
      const summary = { id: next.id, input: next.input, title: next.input.intent, stage: next.stage, mode: next.mode, createdAt: next.createdAt };
      setRuns((items) => [summary, ...items.filter((item) => item.id !== next.id)]);
      if ("pattern" in data) setIntent("");
    } catch (cause) {
      const message = (cause as Error).message;
      if ("pattern" in data) setSubmitError(message);
      else setActionError(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setToast(message);
    } catch {
      setActionError("Clipboard access is unavailable in this browser.");
      setToast("Clipboard access unavailable");
    }
  }

  function rail() {
    const samples = runs.filter((item) => item.mode === "sample");
    const recent = runs.filter((item) => item.mode !== "sample").slice(0, 3);
    const taskLink = (item: RunSummary) => {
      const Icon = patternIcons[item.input.pattern];
      const chosen = screen === "review" && selected === item.id;
      return <button key={item.id} className={`task-link ${chosen ? "selected" : ""}`} aria-current={chosen || undefined} onClick={() => open(item.id)}>
        <span className="task-icon"><Icon size={16} /></span>
        <span className="task-label"><strong>{item.title}</strong><small>{item.mode === "sample" ? patterns[item.input.pattern].label
          : <>{modeLabels[item.mode]} · <time dateTime={item.createdAt}>{runDates.format(new Date(item.createdAt))}</time></>}</small></span>
        {item.stage === "validated" ? <CircleCheck size={15} className="rail-pass" aria-label="Validated" />
          : item.stage === "failed" ? <AlertTriangle size={15} className="rail-fail" aria-label="Failed" />
          : <LoaderCircle size={15} className="spin rail-running" aria-label={stageLabels[item.stage]} />}
      </button>;
    };
    return <>
      <button className="brand" onClick={() => navigate("home")} aria-label="Task Foundry home">
        <FoundryMark /><span>Task Foundry</span>
      </button>
      <nav aria-label="Workspace">
        <div className="rail-group primary-nav">
          <button aria-current={screen === "home" ? "page" : undefined} onClick={() => navigate("home")}><LayoutDashboard size={18} /> Workbench</button>
          <button aria-current={screen === "review" ? "page" : undefined} onClick={() => navigate("review")}><Layers2 size={18} /> Review workspace</button>
          <button aria-current={screen === "history" ? "page" : undefined} onClick={() => navigate("history")}><History size={18} /> Run history{active.length > 0 && <span className="rail-count">{active.length}</span>}</button>
          <button aria-current={screen === "terminal" ? "page" : undefined} onClick={() => navigate("terminal")}><Terminal size={18} /> Terminal</button>
        </div>
        {samples.length > 0 && <div className="rail-group"><h2>Sample tasks</h2>{samples.map(taskLink)}</div>}
        {recent.length > 0 && <div className="rail-group"><h2>Recent runs</h2>{recent.map(taskLink)}</div>}
      </nav>
      <div className="rail-bottom">
        {(config ?? current) && <div className="rail-repo"><GitFork size={17} /><div><strong>{config?.repository ?? current?.repository}</strong><code>{(config?.commit ?? current?.commit)?.slice(0, 7)}</code></div></div>}
        <div className="rail-service"><span className={`service-dot ${listError ? "offline" : loading ? "connecting" : ""}`} />
          {listError ? "Workspace disconnected" : loading ? "Connecting…" : preview ? "Public evidence preview" : "Local runner connected"}
        </div>
      </div>
    </>;
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to workspace</a>
    <aside className="rail">{rail()}</aside>
    <div className="app-main">
      <header className="topbar">
        <div className="topbar-context">
          <button className="icon-btn mobile-menu" aria-label="Open navigation" onClick={() => setDialog("drawer")}><Menu size={22} /></button>
          <span className="desktop-context">Innodata <span>/</span> <strong>Track 1</strong></span>
          <span className="mobile-brand"><FoundryMark /><strong>Task Foundry</strong></span>
        </div>
        <div className="topbar-actions">
          <button className="action search-trigger" aria-label="Search runs" onClick={() => setDialog("search")}><Search size={16} /><span>Search runs</span><kbd>{navigator.platform.includes("Mac") ? <Command size={11} /> : "Ctrl"} K</kbd></button>
          <button className="action primary generate-trigger" onClick={showGenerator} disabled={!config}>
            {preview ? <Terminal size={18} /> : <Plus size={19} />} {preview ? "Run locally" : "Generate task"}
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {(listError || runError || actionError) && <div className="notice error" role="alert"><AlertTriangle size={18} />
          <span>{actionError || runError || listError}</span>
          {actionError && <button className="icon-btn" aria-label="Dismiss error" onClick={() => setActionError("")}><X size={16} /></button>}
          {runError && selected !== runs[0]?.id && runs[0] && <button className="action small" onClick={() => open(runs[0].id)}>Open sample</button>}
        </div>}
        <Suspense fallback={<LoadingReview />}>
        {screen === "home" ? <Workbench featured={current ? featuredEvidence(current) : bootstrap?.featured} runs={runs} bundleUrl={config?.bundleUrl} canGenerate={canExecute} onGenerate={showGenerator} onReview={open} onTerminal={openTerminal} onHistory={() => navigate("history")} />
          : screen === "history" ? <HistoryView runs={runs} onOpen={open} loading={loading} />
          : current ? screen === "terminal" ? <TerminalView key={current.id} run={current} runs={runs} variant={variant} attemptNumber={location.attempt}
            onRun={openTerminal} onVariant={(next) => go({ ...location, id: selected, variant: next }, true)}
            onAttempt={(attempt) => go({ ...location, id: selected, attempt }, true)} onReview={() => open(selected, variant, location.attempt)} onCopy={copy} />
          : <Review key={current.id} run={current} variant={variant} attemptNumber={location.attempt} submitting={submitting} canExecute={canExecute}
            onVariant={(next) => go({ ...location, id: selected, variant: next }, true)}
            onAttempt={(attempt) => go({ ...location, id: selected, attempt }, true)}
            onReplay={() => void submit({ replayId: current.id })} onLogs={(attempt) => openTerminal(current.id, variant, attempt)} onCopy={copy} />
          : loading || selected && !runError ? <LoadingReview />
          : !runError && !listError && <div className="empty-state"><FileStack size={28} /><strong>No tasks yet</strong><button className="action primary" onClick={() => setDialog("generate")}><Plus size={18} /> Generate a task</button></div>}
        </Suspense>
      </main>
    </div>
    {dialog === "drawer" && <Modal kind="drawer" title="Workspace navigation" onClose={() => setDialog(undefined)}><div className="drawer-rail">{rail()}</div></Modal>}
    {dialog === "search" && <SearchDialog runs={runs} onOpen={open} onClose={() => setDialog(undefined)} />}
    {dialog === "generate" && <GenerateDialog pattern={pattern} intent={intent} model={config?.model} busy={submitting} error={submitError}
      onPattern={setPattern} onIntent={setIntent} onSubmit={() => void submit({ pattern, intent })} onClose={() => setDialog(undefined)} />}
    {dialog === "setup" && <Modal title="Run Task Foundry locally" onClose={() => setDialog(undefined)}>
      <p className="muted">This public preview serves recorded validation evidence. The local runner generates new tasks and replays saved ones in clean checkouts.</p>
      <pre className="setup-commands" tabIndex={0}>{setupCommands}</pre>
      <div className="modal-actions">
        <a className="action" href="https://github.com/AnuranjanJain/Innodata-26#run-locally">Setup guide</a>
        <button className="action primary" onClick={() => void copy(setupCommands, "Setup commands copied")}><Clipboard size={16} /> Copy commands</button>
      </div>
    </Modal>}
    {toast && <div className="toast-message" role="status"><Activity size={16} />{toast}</div>}
  </div>;
}
