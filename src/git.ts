import { execFile } from "node:child_process";
import { readdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export interface Commit {
  /** Author date in the author's own clock, e.g. 2026-03-04T14:05:06+03:00 */
  date: string;
  subject: string;
  files: string[];
}

export async function git(args: string[], cwd?: string): Promise<string> {
  const { stdout } = await run("git", args, {
    cwd,
    maxBuffer: 1024 * 1024 * 1024,
    // A partial clone would otherwise download missing objects. We never touch the network.
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
  });
  return stdout;
}

const SKIP = new Set(["node_modules", "vendor", "Library", "dist", "build", "target", "venv"]);

/** Finds repositories, including worktrees and submodules, whose .git is a file. */
export async function findRepos(root: string, depth = 5): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const found = entries.some((e) => e.name === ".git") ? [await realpath(root)] : [];
  if (depth === 0) return found;
  const nested = await Promise.all(
    entries
      .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !SKIP.has(e.name))
      .map((e) => findRepos(join(root, e.name), depth - 1)),
  );
  return [...new Set([...found, ...nested.flat()])];
}

export async function configuredEmail(cwd?: string): Promise<string | undefined> {
  try {
    return (await git(["config", "user.email"], cwd)).trim() || undefined;
  } catch {
    return undefined;
  }
}

/** GitHub's private commit emails contain the username: 123+octocat@users.noreply.github.com */
export function githubHandle(emails: string[]): string | undefined {
  for (const email of emails) {
    const username = /^(?:\d+\+)?([a-z\d-]+)@users\.noreply\.github\.com$/i.exec(email)?.[1];
    if (username) return `@${username}`;
  }
  return undefined;
}

export async function readCommits(repo: string, year: number, emails: Set<string>): Promise<Commit[]> {
  const out = await git(
    [
      "-c", "core.quotePath=false",
      "log",
      // Named branches only: --all would also count stashes and tool-made checkpoint refs.
      "--branches", "--remotes",
      "--no-merges", "--no-show-signature", "--no-ext-diff", "--no-textconv", "--no-color",
      `--since-as-filter=${year - 1}-12-30`,
      "--name-only",
      "--format=%x1e%ae%x1f%aI%x1f%s%x1f",
    ],
    repo,
  );
  const commits: Commit[] = [];
  for (const record of out.split("\x1e").slice(1)) {
    const [email = "", date = "", subject = "", files = ""] = record.split("\x1f");
    if (!emails.has(email.toLowerCase())) continue;
    commits.push({ date, subject, files: files.split("\n").filter(Boolean) });
  }
  return commits;
}
