import { basename, extname } from "node:path";
import type { Commit } from "./git.js";

export interface Stats {
  year: number;
  /** Last day covered, YYYY-MM-DD */
  until: string;
  /** GitHub profiles count contributions: commits, pull requests, issues and reviews */
  unit: "commit" | "contribution";
  total: number;
  /** Total per day, from January 1 to `until` */
  days: number[];
  activeDays: number;
  longestStreak: number;
  /** 0-23, or null when unknown */
  busiestHour: number | null;
  topLanguage: string | null;
  /** 0-6 from Sunday, or null without activity */
  busiestWeekday: number | null;
  /** Languages touched by at least 5% of commits */
  languages: number;
  /** Shares of the total, 0-1. Those that need an hour are 0 when it is unknown. */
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

type ByCommit = Pick<Stats, "unit" | "busiestHour" | "topLanguage" | "languages" | "night" | "early" | "office">;

function fromDays(days: number[], year: number, until: string, rest: ByCommit): Stats {
  const start = dayNumber(`${year}-01-01`);
  const total = days.reduce((a, b) => a + b, 0);
  const share = (n: number) => (total ? n / total : 0);

  let longestStreak = 0;
  let streak = 0;
  const weekdays = new Map<number, number>();
  days.forEach((n, i) => {
    streak = n ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
    const weekday = new Date((start + i) * DAY).getUTCDay();
    weekdays.set(weekday, (weekdays.get(weekday) ?? 0) + n);
  });

  const firstDays = dayNumber(`${year}-07-01`) - start;
  const secondDays = days.length - firstDays;
  const first = days.slice(0, firstDays).reduce((a, b) => a + b, 0);
  const paceChange = first >= 20 && secondDays >= 60 ? (total - first) / secondDays / (first / firstDays) : null;

  return {
    ...rest, year, until, total, days, longestStreak, paceChange,
    activeDays: days.filter(Boolean).length,
    busiestWeekday: mostCommon(weekdays),
    weekend: share((weekdays.get(0) ?? 0) + (weekdays.get(6) ?? 0)),
    firstHalf: share(first),
  };
}

const emptyDays = (year: number, until: string) =>
  Array<number>(dayNumber(until) - dayNumber(`${year}-01-01`) + 1).fill(0);

/** Stats from a GitHub profile, which has totals per day but no hours or languages. */
export function contributionStats(byDate: Map<string, number>, year: number, until: string): Stats {
  const start = dayNumber(`${year}-01-01`);
  const days = emptyDays(year, until).map((_, i) => byDate.get(new Date((start + i) * DAY).toISOString().slice(0, 10)) ?? 0);
  return fromDays(days, year, until, {
    unit: "contribution", busiestHour: null, topLanguage: null, languages: 0, night: 0, early: 0, office: 0,
  });
}

export function computeStats(input: Commit[], year: number, until: string): Stats {
  const commits = dedupe(input).filter((c) => c.date >= `${year}` && c.date.slice(0, 10) <= until);
  const start = dayNumber(`${year}-01-01`);
  const days = emptyDays(year, until);
  const hours = new Map<number, number>();
  const languages = new Map<string, number>();
  let night = 0;
  let early = 0;
  let office = 0;

  for (const { date, files } of commits) {
    const day = dayNumber(date.slice(0, 10));
    days[day - start] = (days[day - start] ?? 0) + 1;
    const hour = Number(date.slice(11, 13));
    hours.set(hour, (hours.get(hour) ?? 0) + 1);
    const isWeekend = [0, 6].includes(new Date(day * DAY).getUTCDay());
    if (hour >= 22 || hour < 5) night++;
    if (hour >= 5 && hour < 9) early++;
    if (!isWeekend && hour >= 9 && hour < 18) office++;
    // One vote per commit, so a single huge generated file cannot decide the winner.
    for (const lang of new Set(files.map(languageOf))) {
      if (lang) languages.set(lang, (languages.get(lang) ?? 0) + 1);
    }
  }

  const share = (n: number) => (commits.length ? n / commits.length : 0);
  return fromDays(days, year, until, {
    unit: "commit", busiestHour: mostCommon(hours), topLanguage: mostCommon(languages),
    languages: [...languages.values()].filter((n) => n >= commits.length * 0.05).length,
    night: share(night), early: share(early), office: share(office),
  });
}
