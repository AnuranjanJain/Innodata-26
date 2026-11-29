import type { Input, Pattern, Task } from "../shared/contracts.ts";

export type Edit = { before: string; after: string };
export type Draft = Omit<Task, "patches">;
type Seed = { draft: Draft; tests: string; reference: Edit[]; mistake: Edit[] };

export const sampleInputs: Record<Pattern, string> = {
  rule: "Allow Click choices to ignore surrounding whitespace when explicitly enabled.",
  transition: "Temporarily replace a context object and restore it on scope exit.",
  view: "Expose the captured mixed output as lines while preserving interior empty lines.",
};

function seed(title: string, summary: string, requirements: [string, string][], tests: string,
  reference: Edit[], mistake: Edit[]): Seed {
  return {
    draft: {
      title, summary,
      requirements: requirements.map(([title, description], index) => ({
        id: `REQ-0${index + 1}`, title, description, kind: index === 0 ? "behavior" : "edge",
      })),
      checks: [
        { name: "test_primary_behavior", title: requirements[0][0], requirement: "REQ-01", baseline: "fail" },
        { name: "test_edge_case", title: requirements[1][0], requirement: "REQ-02", baseline: "fail" },
      ],
      target: "test_edge_case", corrections: [],
    },
    tests, reference, mistake,
  };
}

function choice(): Seed {
  const signature = "        self, choices: cabc.Iterable[_ValueT_co], case_sensitive: bool = True";
  const normalizer = "        normed_value = choice.name if isinstance(choice, enum.Enum) else str(choice)";
  const trim = { before: normalizer, after: normalizer + "\n\n        if self.trim_whitespace:\n            normed_value = normed_value.strip()" };
  const edits = [
    { before: signature, after: "        self,\n        choices: cabc.Iterable[_ValueT_co],\n        case_sensitive: bool = True,\n        *,\n        trim_whitespace: bool = False," },
    { before: "        self.case_sensitive = case_sensitive", after: "        self.case_sensitive = case_sensitive\n        self.trim_whitespace = trim_whitespace" },
  ];
  return seed("Trim whitespace in choices",
    "Let command authors opt into whitespace-tolerant choice matching while preserving original values.",
    [
      ["Trim only when enabled", "Add a keyword-only trim_whitespace flag to click.Choice, defaulting to False. When enabled, strip surrounding whitespace from inputs and declared choice labels before the existing context normalization and case folding. Return the original choice value."],
      ["Preserve whitespace inside a choice", "Trim spaces and tabs around a choice without removing spaces or tabs inside it. Combine trimming with case_sensitive=False. Existing matching stays unchanged with the flag disabled."],
    ], `import click
from click.testing import CliRunner


def invoke(choices, value, **kwargs):
    try:
        choice = click.Choice(choices, **kwargs)
    except TypeError as error:
        if "trim_whitespace" not in str(error):
            raise
        return "trim_whitespace is unavailable"

    @click.command()
    @click.option("--mode", type=choice)
    def cli(mode):
        click.echo(repr(mode))

    result = CliRunner().invoke(cli, ["--mode", value])
    return result.stdout.strip() if result.exit_code == 0 else result.stderr.strip()


def test_primary_behavior():
    check(invoke(["  Fast  "], " Fast ", trim_whitespace=True), "'  Fast  '")


def test_edge_case():
    check(invoke(["Read Only"], "\\tREAD ONLY\\t", trim_whitespace=True, case_sensitive=False), "'Read Only'")
`,
    [...edits, trim], [...edits, { ...trim, after: trim.after.replace(".strip()", '.strip(" ")') }]);
}

function transition(): Seed {
  const anchor = "    @contextmanager\n    def scope(";
  const scope = `    @contextmanager
    def use_object(self, obj: t.Any) -> cabc.Generator[Context]:
        """Temporarily replace the object stored on this context."""
        previous = self.obj
        self.obj = obj
        try:
            yield self
        finally:
            self.obj = previous

`;
  return seed("Temporarily replace a context object",
    "Give Click command helpers a scoped way to swap context state and restore the previous value.",
    [
      ["Set the object for the scope", "Add Context.use_object(obj), a context manager that yields the same Context instance and temporarily sets its obj to the supplied object. Restore the exact previous object on normal exit. Leave the current-context stack untouched."],
      ["Restore state after a nested error", "Nested calls restore the immediately enclosing value in last-in, first-out order, even when the inner block raises. Propagate the original exception. Accept None as a temporary value."],
    ], `import click


class ScopeError(Exception):
    pass


def test_primary_behavior():
    ctx = click.Context(click.Command("sample"), obj="base")
    use_object = getattr(ctx, "use_object", None)
    actual = "use_object is unavailable"
    if use_object:
        with use_object("temporary") as entered:
            actual = [entered is ctx, ctx.obj, click.get_current_context(silent=True) is None]
        actual.append(ctx.obj)
    check(actual, [True, "temporary", True, "base"])


def test_edge_case():
    ctx = click.Context(click.Command("sample"), obj="base")
    use_object = getattr(ctx, "use_object", None)
    actual = "use_object is unavailable"
    if use_object:
        actual = []
        with use_object("outer"):
            try:
                with use_object(None):
                    actual.append(ctx.obj)
                    raise ScopeError
            except ScopeError:
                actual.extend(["propagated", ctx.obj])
        actual.append(ctx.obj)
    check(actual, [None, "propagated", "outer", "base"])
`,
    [{ before: anchor, after: scope + anchor }],
    [{ before: anchor, after: scope.replace("        finally:\n            self.obj = previous", "        except Exception:\n            raise\n        else:\n            self.obj = previous") + anchor }]);
}

function stream(intent: string): Seed {
  const property = /\bstderr\b/i.test(intent) && !/\b(mixed|stdout)\b/i.test(intent) ? "stderr"
    : /\bstdout\b/i.test(intent) && !/\b(mixed|stderr)\b/i.test(intent) ? "stdout" : "output";
  const description = { stdout: "standard output", stderr: "standard error", output: "mixed terminal output" }[property];
  const anchor = "    @property\n    def stdout(self) -> str:";
  const implementation = `    @property
    def ${property}_lines(self) -> list[str]:
        """Return the captured ${description} as a fresh list of lines."""
        return self.${property}.splitlines()

`;
  const expected = { output: '["out", "err", "last"]', stdout: '["out", "last"]', stderr: '["err"]' }[property];
  return seed(`Expose ${description} as lines`,
    `Give callers a line-oriented view of ${description} captured by CliRunner.`,
    [
      ["Keep captured line order", `Add the Result.${property}_lines read-only property. Return a fresh list of lines from Result.${property} in captured order. Use str.splitlines() semantics and preserve the existing decoded stream properties.`],
      ["Keep interior empty lines", "Preserve blank lines inside the selected stream, omit line endings, and avoid adding an extra line for a trailing newline. Return an empty list when the stream is empty."],
    ], `import click
from click.testing import CliRunner


def test_primary_behavior():
    @click.command()
    def cli():
        click.echo("out")
        click.echo("err", err=True)
        click.echo("last")

    result = CliRunner().invoke(cli)
    check(getattr(result, "${property}_lines", "line view is unavailable"), ${expected})


def test_edge_case():
    @click.command()
    def cli():
        click.echo("first\\n\\nlast", err=${property === "stderr" ? "True" : "False"})

    @click.command()
    def silent():
        pass

    runner = CliRunner()
    view = getattr(runner.invoke(cli), "${property}_lines", "line view is unavailable")
    empty = getattr(runner.invoke(silent), "${property}_lines", "line view is unavailable")
    check([view, empty], [["first", "", "last"], []])
`,
    [{ before: anchor, after: implementation + anchor }],
    [{ before: anchor, after: implementation.replace(`self.${property}.splitlines()`, `[line for line in self.${property}.splitlines() if line]`) + anchor }]);
}

export function seedFor(input: Input, sample: boolean) {
  if (!sample && !/\b(trim|whitespace)\b/i.test(input.intent) && input.pattern === "rule") {
    throw new Error("Guided mode supports whitespace trimming for Choice. Configure a model for other rule intents.");
  }
  if (!sample && !/\b(object|obj)\b/i.test(input.intent) && input.pattern === "transition") {
    throw new Error("Guided mode supports a temporary Context object. Configure a model for other state intents.");
  }
  if (!sample && !/\b(lines?|splitlines)\b/i.test(input.intent) && input.pattern === "view") {
    throw new Error("Guided mode supports a line view of mixed output, stdout, or stderr. Configure a model for other views.");
  }
  if (input.pattern === "rule") return choice();
  if (input.pattern === "transition") return transition();
  return stream(input.intent);
}
