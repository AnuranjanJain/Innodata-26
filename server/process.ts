import { spawn } from "node:child_process";

type Options = { cwd: string; input?: string; timeout?: number; env?: NodeJS.ProcessEnv };
export type CommandResult = { code: number | null; logs: string; stdout: string; stderr: string; error?: string };

export function command(program: string, args: string[], options: Options): Promise<CommandResult> {
  return new Promise((resolve) => {
    const child = spawn(program, args, { cwd: options.cwd, env: options.env, detached: process.platform !== "win32" });
    let stdout = "";
    let stderr = "";
    let error: string | undefined;
    const kill = (reason: string) => {
      error = reason;
      if (child.pid) {
        try {
          if (process.platform === "win32") child.kill("SIGKILL");
          else process.kill(-child.pid, "SIGKILL");
        } catch { /* the process already exited */ }
      }
    };
    const timer = setTimeout(() => kill(`Timed out after ${options.timeout ?? 45_000} ms`), options.timeout ?? 45_000);
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
      if (stdout.length > 2_000_000) kill("Command exceeded the output limit");
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
      if (stderr.length > 2_000_000) kill("Command exceeded the output limit");
    });
    child.on("error", (cause) => { error = cause.message; });
    child.stdin.on("error", () => {});
    child.stdin.end(options.input);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, error, logs: [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join("\n") });
    });
  });
}

export async function requireCommand(program: string, args: string[], options: Options) {
  const result = await command(program, args, options);
  if (result.error || result.code !== 0) throw new Error([result.error ?? `${program} exited with code ${result.code}`, result.logs].filter(Boolean).join("\n"));
  return result.stdout.replace(/\r?\n$/, "");
}
