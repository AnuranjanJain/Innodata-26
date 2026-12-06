import { variants } from "./contracts.ts";
import type { Run, RunSummary, Variant, WorkspaceConfig } from "./contracts.ts";

export type Verdict = { tone: "muted" | "error" | "pass"; label: string };
export type FeaturedEvidence = { id: string; title: string; commit: string; outcomes: Record<Variant, Verdict> };
export type PreviewBootstrap = { config: WorkspaceConfig; runs: RunSummary[]; featured: FeaturedEvidence };

export function featuredEvidence(run: Run): FeaturedEvidence {
  const attempt = run.attempts.at(-1);
  function verdict(variant: Variant): Verdict {
    const result = attempt?.results[variant];
    if (!result) return { tone: "muted", label: "No results yet" };
    if (result.error) return { tone: "error", label: "Infrastructure error" };
    const failures = result.tests.filter((test) => test.status === "fail").length;
    if (failures) return { tone: "error", label: `${failures} failed` };
    return {
      tone: "pass",
      label: result.tests.some((test) => test.status === "skip") ? "Passed with skips" : "All checks passed",
    };
  }
  const outcomes = Object.fromEntries((Object.keys(variants) as Variant[]).map((variant) => [variant, verdict(variant)])) as Record<Variant, Verdict>;
  return { id: run.id, commit: run.commit, title: attempt?.task?.title ?? run.input.intent, outcomes };
}
