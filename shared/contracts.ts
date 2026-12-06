export const patterns = {
  rule: { label: "Add a rule", area: "Choice conversion and token normalization" },
  transition: { label: "Add a state transition", area: "Context scopes and lifecycle" },
  view: { label: "Add a derived view", area: "CliRunner result streams" },
  aliases: { label: "Add command routing", area: "Group lookup and command listing" },
  provenance: { label: "Add parameter introspection", area: "Context values and parameter sources" },
} as const;

export type Pattern = keyof typeof patterns;
export type Input = { pattern: Pattern; intent: string };
export const variants = {
  base: "Starting repo",
  reference: "Reference solution",
  mistake: "Deliberate mistake",
} as const;
export type Variant = keyof typeof variants;
export type Requirement = { id: string; title: string; description: string; kind: "behavior" | "edge" };
export type FeatureCheck = { name: string; requirement: string; title: string; baseline: "fail" | "pass" };
export type Task = {
  title: string;
  summary: string;
  requirements: Requirement[];
  checks: FeatureCheck[];
  target: string;
  patches: { tests: string; reference: string; mistake: string };
  corrections: string[];
};
export type TestResult = {
  id: string;
  suite: "regression" | "feature";
  status: "pass" | "fail" | "error" | "skip";
  message?: string;
  expected?: unknown;
  actual?: unknown;
};
export type VariantResult = { variant: Variant; tests: TestResult[]; logs: string; error?: string; durationMs: number };
export type Stage = "queued" | "context" | "requirements" | "authoring" | "mutation" | "patches" | Variant | "validated" | "failed";
export const stageLabels: Record<Stage, string> = {
  queued: "Queued", context: "Reading repository", requirements: "Drafting requirements",
  authoring: "Writing tests and reference", mutation: "Creating deliberate mistake",
  patches: "Preparing patches", base: "Testing starting repo", reference: "Testing reference solution",
  mistake: "Testing deliberate mistake", validated: "Validated", failed: "Run failed",
};
export type Attempt = {
  number: number;
  task?: Task;
  results: Partial<Record<Variant, VariantResult>>;
  failure?: { stage: Stage; kind: "infrastructure" | "validation"; message: string };
  usage: { input: number; output: number; cache: number }[];
};
export type Run = {
  version: 1;
  id: string;
  input: Input;
  repository: string;
  commit: string;
  model: string;
  mode: "sample" | "guided" | "model" | "replay";
  stage: Stage;
  createdAt: string;
  updatedAt: string;
  sourceId?: string;
  runnerPid?: number;
  attempts: Attempt[];
};
export type RunSummary = Pick<Run, "id" | "input" | "stage" | "mode" | "createdAt"> & { title: string };
export type WorkspaceConfig = { model: string | null; repository: string; commit: string; execution: "local" | "preview"; bundleUrl?: string };

export const featurePath = "tests/test_task_foundry.py";
export function checkId(name: string) { return featurePath + "::" + name; }

export function parseInput(value: unknown): Input {
  const input = value as Partial<Input> | null;
  if (!input || typeof input.pattern !== "string" || !Object.hasOwn(patterns, input.pattern)) {
    throw new Error("Choose a supported behavior pattern.");
  }
  if (typeof input.intent !== "string" || input.intent.trim().length < 8 || input.intent.length > 600) {
    throw new Error("Enter a feature intent between 8 and 600 characters.");
  }
  return { pattern: input.pattern, intent: input.intent.trim() };
}
