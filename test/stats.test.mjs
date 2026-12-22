import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { renderSvg } from "../dist/card.js";
import { PERSONAS, pickPersona } from "../dist/persona.js";
import { findRepos, githubHandle, readCommits } from "../dist/git.js";
import { computeStats, languageOf } from "../dist/stats.js";

const commit = (date, subject = date, files = []) => ({ date, subject, files });

test("counts streaks across a month end, in the author's own clock", () => {
  const s = computeStats([
    commit("2026-01-31T23:30:00+03:00"), commit("2026-02-01T00:10:00+03:00"),
    commit("2026-02-02T23:00:00-05:00"), commit("2026-02-05T23:00:00+03:00"),
  ], 2026, "2026-12-31");
  assert.equal(s.longestStreak, 3);
  assert.equal(s.activeDays, 4);
  assert.equal(s.busiestHour, 23);
  assert.deepEqual(s.days.slice(30, 36), [1, 1, 1, 0, 0, 1]);
  assert.equal(s.days.length, 365);
});

test("drops other years, future dates and rebased copies", () => {
  const s = computeStats([
    commit("2025-12-31T12:00:00Z"), commit("2027-01-01T12:00:00Z"), commit("2026-12-30T12:00:00Z"),
    commit("2026-05-01T12:00:00Z", "a"), commit("2026-05-01T12:00:00Z", "a"), commit("2026-05-01T12:00:00Z", "b"),
  ], 2026, "2026-12-22");
  assert.equal(s.commits, 2);
});

test("language gets one vote per commit and ignores generated files", () => {
  const s = computeStats([
    commit("2026-01-01T10:00:00Z", "a", ["a.go", "b.go", "c.go"]),
    commit("2026-01-02T10:00:00Z", "b", ["a.ts"]), commit("2026-01-03T10:00:00Z", "c", ["b.tsx"]),
  ], 2026, "2026-12-31");
  assert.equal(s.topLanguage, "TypeScript");
  assert.equal(languageOf("dist/app.js"), undefined);
});

test("pace compares commits per day, and needs enough data", () => {
  const every = (month, n) => Array.from({ length: n }, (_, i) => commit(`2026-${month}-01T10:00:00Z`, `${month}${i}`));
  const s = computeStats([...every("02", 181), ...every("08", 368)], 2026, "2026-12-31");
  assert.equal(s.paceChange, 2);
  assert.equal(computeStats(every("08", 50), 2026, "2026-12-31").paceChange, null);
});

test("identical messages at different times all count", () => {
  const bumps = Array.from({ length: 30 }, (_, i) => commit(`2026-01-01T10:${10 + i}:00Z`, "bump version"));
  assert.equal(computeStats(bumps, 2026, "2026-12-31").commits, 30);
});

const base = { ...computeStats([], 2026, "2026-12-31"), commits: 900, activeDays: 200, longestStreak: 9, paceChange: 1.1 };
base.days[99] = 34;

test("each trait wins its own hook", () => {
  const cases = {
    night: { night: 0.4 }, early: { early: 0.4 }, weekend: { weekend: 0.5 }, office: { office: 0.95 },
    "second-half": { paceChange: 2 }, "first-half": { paceChange: 0 }, streak: { longestStreak: 45 },
    machine: { activeDays: 50 }, polyglot: { languages: 6 }, "big-day": {}, quiet: { commits: 5, night: 1 },
  };
  for (const [id, traits] of Object.entries(cases)) assert.equal(pickPersona({ ...base, ...traits }).id, id);
  assert.deepEqual(Object.keys(cases).sort(), PERSONAS.map((p) => p.id).sort());
});

test("text is readable on every palette", () => {
  const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const { id, palette } of PERSONAS) for (const key of ["ink", "muted"]) {
    const [a, b] = [luminance(palette[key]), luminance(palette.bg)].sort((x, y) => y - x);
    assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${id} ${key}`);
  }
});

test("takes the handle only from GitHub's private emails", () => {
  assert.equal(githubHandle(["me@example.com", "123+Octo-Cat@users.noreply.github.com"]), "@Octo-Cat");
  assert.equal(githubHandle(["octocat@users.noreply.github.com"]), "@octocat");
  assert.equal(githubHandle(["me@example.com", "x@users.noreply.github.com.evil.com"]), undefined);
});

test("empty year still renders, and names are escaped", () => {
  const svg = renderSvg(computeStats([], 2026, "2026-12-31"), "<b>&");
  assert.ok(!svg.includes("NaN") && !svg.includes("<b>"));
});

test("reads a real repository, without stashes, merges or other authors", async () => {
  const root = mkdtempSync(join(tmpdir(), "wrapped-"));
  const repo = join(root, "group", "repo");
  try {
    mkdirSync(repo, { recursive: true });
    const git = (args, email = "me@example.com", date = "2026-03-01T10:00:00+03:00") =>
      execFileSync("git", ["-c", "commit.gpgsign=false", ...args], { cwd: repo, stdio: "pipe", env: { ...process.env,
        GIT_AUTHOR_NAME: "x", GIT_COMMITTER_NAME: "x", GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_EMAIL: email,
        GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    git(["init", "-q", "-b", "main"]);
    writeFileSync(join(repo, "çalış.py"), "1");
    git(["add", "."]); git(["commit", "-qm", "mine"], "Me@Example.com");
    git(["checkout", "-qb", "side"]);
    git(["commit", "-qm", "theirs", "--allow-empty"], "other@example.com");
    git(["checkout", "-q", "main"]);
    git(["merge", "-q", "--no-ff", "-m", "merge", "side"]);
    writeFileSync(join(repo, "çalış.py"), "2");
    git(["stash", "-q"]);

    const repos = await findRepos(root);
    assert.equal(repos.length, 1);
    const commits = await readCommits(repos[0], 2026, new Set(["me@example.com"]));
    assert.deepEqual(commits, [{ date: "2026-03-01T10:00:00+03:00", subject: "mine", files: ["çalış.py"] }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("source has no network code", () => {
  for (const f of ["cli", "git", "stats", "persona", "card"]) {
    assert.doesNotMatch(readFileSync(new URL(`../dist/${f}.js`, import.meta.url), "utf8"), /\bfetch\(|node:(http|https|net|tls|dns)/);
  }
});
