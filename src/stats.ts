import { basename, extname } from "node:path";
import type { Commit } from "./git.js";

export interface Stats {
  year: number;
  /** Last day covered, YYYY-MM-DD */
  until: string;
  commits: number;
  /** Commits per day, from January 1 to `until` */
  days: number[];
  activeDays: number;
  longestStreak: number;
  /** 0-23, or null without commits */
  busiestHour: number | null;
  topLanguage: string | null;
  /** Languages touched by at least 5% of commits */
  languages: number;
  /** Shares of all commits, 0-1 */
  night: number;
  early: number;
  weekend: number;
  office: number;
  firstHalf: number;
  /** Daily pace of July onwards divided by January-June, or null when there is too little data */
  paceChange: number | null;
}

const LANGUAGES: Record<string, string> = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript",
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin", kts: "Kotlin", scala: "Scala",
  rb: "Ruby", php: "PHP", cs: "C#", c: "C", h: "C", cpp: "C++", cc: "C++", hpp: "C++",
  swift: "Swift", m: "Objective-C", dart: "Dart", ex: "Elixir", exs: "Elixir", erl: "Erlang",
  hs: "Haskell", clj: "Clojure", lua: "Lua", r: "R", jl: "Julia", zig: "Zig",
  sh: "Shell", bash: "Shell", zsh: "Shell", sql: "SQL", vue: "Vue", svelte: "Svelte", astro: "Astro",
  html: "HTML", css: "CSS", scss: "CSS", less: "CSS", tf: "Terraform", sol: "Solidity",
};
const GENERATED = /(^|\/)(node_modules|vendor|dist|build|generated)\/|\.min\.(js|css)$/;

export function languageOf(file: string): string | undefined {
  if (GENERATED.test(file)) return undefined;
  return LANGUAGES[extname(basename(file)).slice(1).toLowerCase()];
}

/** Rebases, cherry-picks and second clones keep the author date and subject, but not the hash. */
export function dedupe(commits: Commit[]): Commit[] {
  return [...new Map(commits.map((c) => [`${Date.parse(c.date)}\0${c.subject}`, c])).values()];
}

const DAY = 86_400_000;
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY;

function mostCommon<T>(counts: Map<T, number>): T | null {
  let best: T | null = null;
  let max = 0;
  for (const [key, n] of counts) if (n > max) [best, max] = [key, n];
  return best;
}

export function computeStats(input: Commit[], year: number, until: string): Stats {
  const commits = dedupe(input).filter((c) => c.date >= `${year}` && c.date.slice(0, 10) <= until);
  const start = dayNumber(`${year}-01-01`);
  const days = Array<number>(dayNumber(until) - start + 1).fill(0);
  const hours = new Map<number, number>();
  const languages = new Map<string, number>();
  let night = 0;
  let early = 0;
  let weekend = 0;
  let office = 0;

  for (const { date, files } of commits) {
    const day = dayNumber(date.slice(0, 10));
    days[day - start] = (days[day - start] ?? 0) + 1;
    const hour = Number(date.slice(11, 13));
    hours.set(hour, (hours.get(hour) ?? 0) + 1);
    const isWeekend = [0, 6].includes(new Date(day * DAY).getUTCDay());
    if (hour >= 22 || hour < 5) night++;
    if (hour >= 5 && hour < 9) early++;
    if (isWeekend) weekend++;
    else if (hour >= 9 && hour < 18) office++;
    // One vote per commit, so a single huge generated file cannot decide the winner.
    for (const lang of new Set(files.map(languageOf))) {
      if (lang) languages.set(lang, (languages.get(lang) ?? 0) + 1);
    }
  }

  let longestStreak = 0;
  let streak = 0;
  for (const n of days) {
    streak = n ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
  }

  const total = commits.length;
  const firstDays = dayNumber(`${year}-07-01`) - start;
  const secondDays = days.length - firstDays;
  const first = days.slice(0, firstDays).reduce((a, b) => a + b, 0);
  const paceChange = first >= 20 && secondDays >= 60 ? (total - first) / secondDays / (first / firstDays) : null;
  const share = (n: number) => (total ? n / total : 0);

  return {
    year, until, commits: total, days, activeDays: days.filter(Boolean).length, longestStreak,
    busiestHour: mostCommon(hours), topLanguage: mostCommon(languages),
    languages: [...languages.values()].filter((n) => n >= total * 0.05).length,
    night: share(night), early: share(early), weekend: share(weekend), office: share(office),
    firstHalf: share(first), paceChange,
  };
}
