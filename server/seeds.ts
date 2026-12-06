import type { Input, Pattern, Task } from "../shared/contracts.ts";

export type Edit = { before: string; after: string };
export type Draft = Omit<Task, "patches">;
type Seed = { draft: Draft; tests: string; reference: Edit[]; mistake: Edit[] };

export const sampleInputs: Record<Pattern, string> = {
  rule: "Allow Click choices to ignore surrounding whitespace when explicitly enabled.",
  transition: "Temporarily replace a context object and restore it on scope exit.",
  view: "Expose the captured mixed output as lines while preserving interior empty lines.",
  aliases: "Register exact command aliases without listing duplicate commands in help.",
  provenance: "Return resolved context parameters selected by their source.",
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

function aliases(): Seed {
  const constructor = "        self.commands = commands";
  const lookup = "        return self.commands.get(cmd_name)";
  const lookupMethod = '    def get_command(self, ctx: Context, cmd_name: str) -> Command | None:\n        """Given a context and a command name,';
  const registration = `    def add_alias(self, alias: str, command_name: str) -> None:
        """Register an alternate spelling for a directly registered command."""
        if not alias or any(char.isspace() for char in alias):
            raise ValueError("An alias must be a non-empty command token.")
        if command_name not in self.commands:
            raise ValueError(f"Unknown registered command {command_name!r}.")
        if alias in self.commands or alias in self._command_aliases:
            raise ValueError(f"Command name or alias {alias!r} is already registered.")
        self._command_aliases[alias] = command_name

`;
  const edits = [
    { before: constructor, after: constructor + "\n        self._command_aliases: dict[str, str] = {}" },
    { before: lookupMethod, after: registration + lookupMethod },
    { before: lookup, after: lookup + " or self.commands.get(\n            self._command_aliases.get(cmd_name, cmd_name)\n        )" },
  ];
  return seed("Register command aliases without duplicate help entries",
    "Give command groups alternate command tokens while keeping the canonical command list clear.",
    [
      ["Route alternate tokens to the registered command", "Add Group.add_alias(alias, command_name). The alias must be a non-empty string without whitespace. The target must be a directly registered command name. Invoking the alias forwards arguments to that command. A command registered under the same token later takes precedence."],
      ["Protect command listings and existing names", "Keep aliases out of Group.list_commands and standard group help. Raise ValueError for an alias that matches an existing command or alias, an invalid alias token, or a target that is not a directly registered command name."],
    ], `import click
from click.testing import CliRunner


def group():
    @click.group()
    def cli():
        pass

    @cli.command()
    @click.argument("name")
    def greet(name):
        click.echo(f"Hello, {name}!")

    return cli


def test_primary_behavior():
    cli = group()
    add_alias = getattr(cli, "add_alias", None)
    actual = "add_alias is unavailable"
    if add_alias:
        add_alias("hi", "greet")
        result = CliRunner().invoke(cli, ["hi", "Ada"])
        actual = [result.exit_code, result.stdout]
    check(actual, [0, "Hello, Ada!\\n"])


def test_edge_case():
    cli = group()
    add_alias = getattr(cli, "add_alias", None)
    actual = "add_alias is unavailable"
    if add_alias:
        add_alias("hi", "greet")
        rejected = []
        for alias, target in [("hi", "greet"), ("greet", "greet"), ("later", "missing"), ("bad token", "greet")]:
            try:
                add_alias(alias, target)
            except ValueError:
                rejected.append(alias)
        with click.Context(cli) as ctx:
            actual = [cli.list_commands(ctx), rejected]
    check(actual, [["greet"], ["hi", "greet", "later", "bad token"]])
`, edits, edits.map((edit, index) => index === 1
      ? { ...edit, after: edit.after.replace("        self._command_aliases[alias] = command_name\n",
        "        self._command_aliases[alias] = command_name\n        self.commands[alias] = self.commands[command_name]\n") }
      : edit));
}

function provenance(): Seed {
  const anchor = "        return self._parameter_source.get(name)";
  const method = `

    def get_params_by_source(self, source: ParameterSource) -> dict[str, t.Any]:
        """Return resolved parameters whose recorded source matches source."""
        return {
            name: value
            for name, value in self.params.items()
            if self.get_parameter_source(name) is source
        }`;
  return seed("Inspect resolved parameters by source",
    "Let commands distinguish values that users supplied from values Click chose.",
    [
      ["Select only resolved parameters from the requested source", "Add Context.get_params_by_source(source), where source is a click.core.ParameterSource. Return a fresh dictionary using the original parameter names and values from ctx.params whose recorded source matches. Exclude keys with no recorded source and return an empty dictionary when none match."],
      ["Keep resolved false, zero, and None values", "Use a parameter's recorded source even when its value is False, 0, or None. Updating the returned dictionary must leave the context's parameter dictionary intact."],
    ], `import click
from click.core import ParameterSource
from click.testing import CliRunner


@click.command()
@click.option("--count", type=int, default=7)
@click.option("--verbose/--no-verbose", default=True)
@click.option("--label", default=None)
@click.pass_context
def inspect_sources(ctx, count, verbose, label):
    select = getattr(ctx, "get_params_by_source", None)
    if select is None:
        return "get_params_by_source is unavailable"

    cli = select(ParameterSource.COMMANDLINE)
    defaults = select(ParameterSource.DEFAULT)
    cli["probe"] = "snapshot"
    return [select(ParameterSource.COMMANDLINE), defaults, select(ParameterSource.PROMPT), "probe" in ctx.params]


def test_primary_behavior():
    result = CliRunner().invoke(inspect_sources, ["--count", "5", "--label", "ok"], standalone_mode=False)
    check(result.return_value, [{"count": 5, "label": "ok"}, {"verbose": True}, {}, False])


def test_edge_case():
    result = CliRunner().invoke(inspect_sources, ["--count", "0", "--no-verbose"], standalone_mode=False)
    check(result.return_value, [{"count": 0, "verbose": False}, {"label": None}, {}, False])
`, [{ before: anchor, after: anchor + method }],
    [{ before: anchor, after: anchor + method.replace("if self.get_parameter_source", "if value and self.get_parameter_source") }]);
}

export function seedFor(input: Input, sample: boolean) {
  if (input.pattern === "aliases") {
    if (!sample && !/\balias(?:es)?\b/i.test(input.intent)) throw new Error("Guided command routing supports command aliases.");
    return aliases();
  }
  if (input.pattern === "provenance") {
    if (!sample && !/\b(sources?|provenance)\b/i.test(input.intent)) throw new Error("Guided introspection supports parameter sources.");
    return provenance();
  }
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
