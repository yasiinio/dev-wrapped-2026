#!/usr/bin/env node
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { renderSvg } from "./card.js";
import { configuredEmail, findRepos, githubHandle, readCommits, type Commit } from "./git.js";
import { fetchContributions, normalizeUsername } from "./github.js";
import { renderPng } from "./png.js";
import { computeStats, contributionStats, type Stats } from "./stats.js";

const YEAR = 2026;
const HELP = `Your year in git, as one PNG.

Usage: dev-wrapped-2026                      Asks for your GitHub username
       dev-wrapped-2026 --github <username>  Card from a public GitHub profile
       dev-wrapped-2026 <folder ...>         Card from the repositories in these
                                             folders, without using the network

  --email <email>  With folders, also count commits by this author email (repeatable)
  --name <text>    Name on the card (default: your GitHub username, if known). Use --name "" for none
  --out <file>     Output file (default: dev-wrapped-2026.png)
  --sample         Make a card from made-up data, reading no repositories
  --no-open        Do not open the card when it is ready
  -h, --help       Show this help
`;

/** Made-up commits from a fixed formula, so the sample card never changes. */
function sample(): Stats {
  const commits: Commit[] = [];
  for (let day = 0; day < 365; day++) {
    const noise = Math.abs(Math.sin(day * 12.9898) * 43758.5453) % 1;
    const weekday = new Date(Date.UTC(YEAR, 0, day + 1)).getUTCDay();
    const count = Math.floor(noise * noise * (weekday % 6 ? 11 : 5) * (1 + 0.4 * Math.sin(day / 40)));
    for (let i = 0; i < count; i++) {
      const at = new Date(Date.UTC(YEAR, 0, day + 1, [23, 14, 1, 16, 22, 10, 0][(day + i) % 7], i));
      commits.push({ date: at.toISOString(), subject: "sample", files: ["app.ts"] });
    }
  }
  return computeStats(commits, YEAR, `${YEAR}-12-31`);
}

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const lastDay = () => (today() < `${YEAR}-12-31` ? today() : `${YEAR}-12-31`);

async function profile(input: string): Promise<{ stats: Stats; handle: string }> {
  const username = normalizeUsername(input);
  const stats = contributionStats(await fetchContributions(username, YEAR), YEAR, lastDay());
  console.log(`GitHub        @${username}`);
  console.log(`Contributions ${stats.total} in ${YEAR}`);
  console.log("Note          Private work counts only if your profile shows private contributions.");
  if (!stats.total) throw new Error(`No ${YEAR} contributions on this profile.`);
  return { stats, handle: `@${username}` };
}

async function askUsername(): Promise<string> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await prompt.question("GitHub username: ");
  } finally {
    prompt.close();
  }
}

async function scan(folders: string[], extraEmails: string[]): Promise<{ stats: Stats; handle?: string }> {
  const until = lastDay();
  const repos = [...new Set((await Promise.all(folders.map((f) => findRepos(resolve(f))))).flat())];
  if (!repos.length) throw new Error(`No git repositories found in ${folders.join(", ")}`);

  const configured = await Promise.all([configuredEmail(), ...repos.map((r) => configuredEmail(r))]);
  const known = [...configured.filter((e) => e !== undefined), ...extraEmails];
  const emails = new Set(known.map((e) => e.toLowerCase()));
  if (!emails.size) throw new Error("No author email found. Pass one with --email.");

  const commits: Commit[] = [];
  let unreadable = 0;
  for (const repo of repos) {
    try {
      commits.push(...(await readCommits(repo, YEAR, emails)));
    } catch {
      unreadable++;
    }
  }
  const stats = computeStats(commits, YEAR, until);
  console.log(`Repositories  ${repos.length}${unreadable ? ` (${unreadable} could not be read)` : ""}`);
  console.log(`Counted as    ${[...emails].join(", ")}`);
  console.log(`Commits       ${stats.total} in ${YEAR}`);
  if (!stats.total) throw new Error(`No ${YEAR} commits by these emails. Add yours with --email.`);
  return { stats, handle: githubHandle(known) };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      email: { type: "string", multiple: true, default: [] },
      github: { type: "string" },
      name: { type: "string" },
      out: { type: "string", default: "dev-wrapped-2026.png" },
      sample: { type: "boolean", default: false },
      "no-open": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) return console.log(HELP);

  if (values.github !== undefined && positionals.length) throw new Error("Use either --github or folders, not both.");

  let username = values.github;
  if (username === undefined && !positionals.length && !values.sample) {
    if (!process.stdin.isTTY) throw new Error("Pass --github <username> or a folder of repositories. See --help.");
    username = await askUsername();
  }
  const { stats, handle } = values.sample
    ? { stats: sample(), handle: undefined }
    : username !== undefined
      ? await profile(username)
      : await scan(positionals, values.email);
  // An explicit --name wins, and --name "" leaves the card anonymous.
  const name = values.name ?? handle;
  const out = resolve(values.out);
  await writeFile(out, renderPng(renderSvg(stats, name)));
  console.log(`Card          ${out}`);
  if (name === undefined && !values.sample) console.log("Tip           Add your handle with --name @you");

  if (!values["no-open"] && process.stdout.isTTY && process.platform !== "win32") {
    spawn(process.platform === "darwin" ? "open" : "xdg-open", [out], { stdio: "ignore", detached: true })
      .on("error", () => {})
      .unref();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
