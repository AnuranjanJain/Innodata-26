import { useEffect, useMemo, useRef } from "react";
import type { PointerEvent, ReactNode } from "react";
import {
  Activity, ArrowDown, ArrowDownToLine, Bug, CircleCheck, FileStack, FlaskConical, GitCommitHorizontal,
  History, Layers3, Plus, Terminal,
} from "lucide-react";
import { patterns, variants } from "../shared/contracts.ts";
import type { Run, RunSummary, Variant } from "../shared/contracts.ts";
import { finished, modeLabels, patternIcons, RunStatus } from "./ui.tsx";

const keys = Object.keys(variants) as Variant[];
const variantIcons = { base: GitCommitHorizontal, reference: CircleCheck, mistake: Bug };
const variantDescriptions = {
  base: "Feature tests expose behavior the starting repo is missing.",
  reference: "The reference patch passes the feature and regression suites.",
  mistake: "One targeted assertion catches the deliberate error.",
};
const dates = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function FoundryMark({ className = "" }: { className?: string }) {
  return <span className={`foundry-mark ${className}`} aria-hidden="true"><i /><i /><i /><i /></span>;
}

function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const section = ref.current;
    if (!section || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      section.removeAttribute("data-awaiting");
      observer.disconnect();
    }, { threshold: 0.08 });
    section.setAttribute("data-awaiting", "");
    observer.observe(section);
    return () => {
      observer.disconnect();
      section.removeAttribute("data-awaiting");
    };
  }, []);
  return <div className="reveal" ref={ref}>{children}</div>;
}

function outcome(run: Run | undefined, variant: Variant) {
  const result = run?.attempts.at(-1)?.results[variant];
  if (!result) return { tone: "muted", label: "No results yet" };
  if (result.error) return { tone: "error", label: "Infrastructure error" };
  const failures = result.tests.filter((test) => test.status === "fail").length;
  const skipped = result.tests.filter((test) => test.status === "skip").length;
  return failures ? { tone: "error", label: `${failures} failed` }
    : { tone: "pass", label: skipped > 0 ? "Passed with skips" : "All checks passed" };
}

export default function Workbench({ featured, runs, bundleUrl, canGenerate, onGenerate, onReview, onTerminal, onHistory }: {
  featured?: Run; runs: RunSummary[]; bundleUrl?: string; canGenerate: boolean; onGenerate: () => void;
  onReview: (id: string, variant?: Variant) => void; onTerminal: (id: string) => void; onHistory: () => void;
}) {
  const task = featured?.attempts.at(-1)?.task;
  const samples = runs.filter((item) => item.mode === "sample");
  const recent = runs.filter((item) => item.mode !== "sample").slice(0, 4);
  const validated = runs.filter((item) => item.stage === "validated").length;
  const active = runs.filter((item) => !finished(item.stage)).length;
  const cursor = useRef<HTMLDivElement>(null);
  const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);

  function hideCursor() {
    cursor.current?.removeAttribute("data-active");
  }

  function moveCursor(event: PointerEvent<HTMLElement>) {
    const ring = cursor.current;
    if (event.pointerType !== "mouse" || !ring || reducedMotion.matches) return;
    const target = event.target as Element;
    ring.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
    ring.toggleAttribute("data-engaged", Boolean(target.closest("button:not(:disabled), a")));
    ring.setAttribute("data-active", "");
  }
  return <div className="workbench">
    <section className="workbench-hero" aria-labelledby="workbench-title"
      onPointerMove={moveCursor} onPointerLeave={hideCursor} onBlur={hideCursor}>
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-copy enter">
        <div className="hero-identity"><FoundryMark /><span>Innodata<br /><strong>Track 1 · Coding Task Factory</strong></span></div>
        <h1 id="workbench-title">Task Foundry<span>.</span></h1>
        <p>Generate coding tasks, compare implementations, and trace test failures back to the requirement they check.</p>
        <div className="hero-actions">
          {bundleUrl ? <a className="action primary" href={bundleUrl} download><ArrowDownToLine size={19} /> Download judge bundle</a>
            : <button className="action primary" onClick={onGenerate} disabled={!canGenerate}><Plus size={19} /> Generate task</button>}
          <button className="action hero-secondary" disabled={!featured} onClick={() => featured && onReview(featured.id)}><FlaskConical size={17} /> Review a sample</button>
        </div>
      </div>
      <div className="hero-preview enter">
        <div className="hero-preview-bar"><Terminal size={17} /><span>Sample validation</span>{featured && <code>{featured.commit.slice(0, 7)}</code>}</div>
        <div className="hero-preview-content">
          <h2>{task?.title ?? "Loading sample…"}</h2>
          {keys.map((key) => {
            const Icon = variantIcons[key];
            const verdict = outcome(featured, key);
            return <button key={key} type="button" className="hero-verdict" disabled={!featured} onClick={() => featured && onReview(featured.id, key)}>
              <Icon size={17} /><span>{variants[key]}</span><strong className={verdict.tone}>{verdict.label}</strong>
            </button>;
          })}
          <button className="hero-terminal-link" disabled={!featured} onClick={() => featured && onTerminal(featured.id)}><Terminal size={15} /> Open terminal output</button>
        </div>
      </div>
      <a className="hero-scroll" href="#workbench-validation"><ArrowDown size={15} /> Explore the workspace</a>
    </section>

    <div className="workbench-metrics enter" aria-label="Workspace totals">
      <div><FileStack size={19} /><span>Saved runs</span><strong>{runs.length}</strong></div>
      <div><CircleCheck size={19} /><span>Validated</span><strong>{validated}</strong></div>
      <div><Activity size={19} /><span>In progress</span><strong>{active}</strong></div>
    </div>

    <Reveal>
      <section className="home-section" id="workbench-validation" aria-labelledby="validation-section-title">
        <div className="home-section-title"><div><div className="workbench-kicker"><FlaskConical size={15} /> Validation</div><h2 id="validation-section-title">One task, three variants</h2></div></div>
        <div className="home-variants">
          {keys.map((key) => {
            const Icon = variantIcons[key];
            const verdict = outcome(featured, key);
            return <button className="home-variant" key={key} onClick={() => featured && onReview(featured.id, key)} disabled={!featured}>
              <span className={`variant-icon ${key}`}><Icon size={20} /></span>
              <h3>{variants[key]}</h3>
              <p>{variantDescriptions[key]}</p>
              <span className={`home-variant-result ${verdict.tone}`}>{verdict.label}</span>
            </button>;
          })}
        </div>
      </section>
    </Reveal>

    <Reveal>
      <section className="home-section home-library" aria-labelledby="library-title">
        <div className="home-section-title"><div><div className="workbench-kicker"><Layers3 size={15} /> Task library</div><h2 id="library-title">Sample tasks</h2></div>
          <button className="action" onClick={onHistory}><History size={16} /> Run history</button>
        </div>
        <div className="home-library-rows">
          {samples.map((item) => {
            const Icon = patternIcons[item.input.pattern];
            return <button className="home-library-row" key={item.id} onClick={() => onReview(item.id)}>
              <span className="history-icon"><Icon size={18} /></span><span><strong>{item.title}</strong><small>{patterns[item.input.pattern].label}</small></span><RunStatus stage={item.stage} />
            </button>;
          })}
          {!samples.length && <p className="muted">No bundled samples are available.</p>}
        </div>
      </section>
    </Reveal>
    {recent.length > 0 && <Reveal>
      <section className="home-section home-library" aria-labelledby="recent-title">
        <div className="home-section-title"><div><div className="workbench-kicker"><History size={15} /> Activity</div><h2 id="recent-title">Recent runs</h2></div></div>
        <div className="home-library-rows">{recent.map((item) => <button className="home-library-row" key={item.id} onClick={() => onReview(item.id)}>
          <span className="history-icon"><Activity size={18} /></span><span><strong>{item.title}</strong><small>{modeLabels[item.mode]} · <time dateTime={item.createdAt}>{dates.format(new Date(item.createdAt))}</time></small></span>
          <RunStatus stage={item.stage} />
        </button>)}</div>
      </section>
    </Reveal>}
    <div className="cursor-ring" ref={cursor} aria-hidden="true"><span /></div>
  </div>;
}
