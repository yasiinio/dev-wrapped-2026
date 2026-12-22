import type { Stats } from "./stats.js";

export interface Palette {
  bg: string;
  ink: string;
  muted: string;
  /** Rays run from low (quiet days) to high (busy days) */
  low: string;
  high: string;
}

interface Copy {
  /** The headline, on two short lines */
  title: [string, string];
  proof: string;
}

export interface Persona {
  id: string;
  palette: Palette;
  copy: (s: Stats) => Copy;
}

const outOf100 = (share: number) => Math.round(share * 100);
const decimal = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export const counted = (n: number, s: Stats) => `${n.toLocaleString("en-US")} ${s.unit}${n === 1 ? "" : "s"}`;
const perActiveDay = (s: Stats) => (s.activeDays ? s.total / s.activeDays : 0);

function biggestDay(s: Stats): { date: string; count: number } {
  const count = Math.max(...s.days);
  const date = new Date(Date.UTC(s.year, 0, s.days.indexOf(count) + 1));
  return { count, date: date.toLocaleDateString("en-US", { day: "numeric", month: "long", timeZone: "UTC" }) };
}

const QUIET: Persona = {
  id: "quiet",
  palette: { bg: "#E6DDF5", ink: "#22103D", muted: "#544070", low: "#A890CC", high: "#7A1FE0" },
  copy: (s) => ({ title: ["Quality", "over quantity"], proof: `${counted(s.total, s)}. I picked my moments.` }),
};

const BIG_DAY: Persona = {
  id: "big-day",
  palette: { bg: "#19D3C5", ink: "#00211F", muted: "#004A45", low: "#0A9488", high: "#00211F" },
  copy: (s) => {
    const { date, count } = biggestDay(s);
    return { title: ["One day I", "went all in"], proof: `${date}: ${counted(count, s)} in a single day.` };
  },
};

/** `score` is how far past "unusual" someone is: 1 is the bar, and the highest score wins. */
const CONTENDERS: (Persona & { score: (s: Stats) => number })[] = [
  {
    id: "night",
    score: (s) => s.night / 0.25,
    palette: { bg: "#17124D", ink: "#F6F3FF", muted: "#B9B2EA", low: "#5A4FC4", high: "#FFE14D" },
    copy: (s) => ({ title: ["I code when", "you sleep"], proof: `${outOf100(s.night)} of every 100 ${s.unit}s landed between 10 pm and 5 am.` }),
  },
  {
    id: "early",
    score: (s) => s.early / 0.25,
    palette: { bg: "#FFC83D", ink: "#2B1700", muted: "#5C3A00", low: "#C98300", high: "#C4200A" },
    copy: (s) => ({ title: ["Shipped", "before coffee"], proof: `${outOf100(s.early)} of every 100 ${s.unit}s landed before 9 am.` }),
  },
  {
    id: "weekend",
    score: (s) => s.weekend / 0.3,
    palette: { bg: "#FF8FC7", ink: "#33001D", muted: "#5E0A38", low: "#D4528F", high: "#5B00B8" },
    copy: (s) => ({ title: ["Weekend?", "What weekend?"], proof: `${outOf100(s.weekend)} of every 100 ${s.unit}s landed on a weekend.` }),
  },
  {
    id: "second-half",
    score: (s) => (s.paceChange ?? 0) / 1.5,
    palette: { bg: "#FF5A2B", ink: "#1D0906", muted: "#3F1206", low: "#FFAE85", high: "#FFF1D6" },
    copy: (s) => ({ title: ["I was just", "warming up"], proof: `From July on, my daily pace was ${decimal(s.paceChange ?? 0)}× the first half.` }),
  },
  {
    id: "first-half",
    score: (s) => (s.paceChange === null ? 0 : 1 / Math.max(s.paceChange, 0.1) / 1.5),
    palette: { bg: "#0B6E4F", ink: "#F2FFF8", muted: "#BCE8D4", low: "#3FA37F", high: "#FFD23F" },
    copy: (s) => ({ title: ["Done", "by summer"], proof: `${outOf100(s.firstHalf)} of every 100 ${s.unit}s landed before July.` }),
  },
  {
    id: "streak",
    score: (s) => s.longestStreak / 21,
    palette: { bg: "#D4FF3A", ink: "#141B00", muted: "#3C4A00", low: "#8DB300", high: "#141B00" },
    copy: (s) => ({ title: ["I couldn't", "stop"], proof: `${s.longestStreak} days in a row without a break.` }),
  },
  {
    id: "machine",
    score: (s) => perActiveDay(s) / 12,
    palette: { bg: "#101010", ink: "#FFFFFF", muted: "#B5B5B5", low: "#6B6B6B", high: "#FF3B30" },
    copy: (s) => ({ title: ["Am I even", "human?"], proof: `${decimal(perActiveDay(s))} ${s.unit}s on an average coding day.` }),
  },
  {
    id: "office",
    score: (s) => s.office / 0.85,
    palette: { bg: "#CFE3FF", ink: "#08204A", muted: "#2B4A80", low: "#7FA6E0", high: "#1240E0" },
    copy: (s) => ({ title: ["Laptop shut", "at six"], proof: `${outOf100(s.office)} of every 100 ${s.unit}s landed in office hours.` }),
  },
  {
    id: "polyglot",
    score: (s) => s.languages / 5,
    palette: { bg: "#4A1FE0", ink: "#FFFFFF", muted: "#DCD2FF", low: "#8F70FF", high: "#5CFFC9" },
    copy: (s) => ({ title: ["Pick one?", "I refuse"], proof: `${s.languages} languages in regular rotation this year.` }),
  },
];

export const PERSONAS: Persona[] = [...CONTENDERS, BIG_DAY, QUIET];

export function pickPersona(stats: Stats): Persona {
  // Shares and ratios say little about a handful of commits.
  if (stats.total < 30) return QUIET;
  const best = CONTENDERS.map((p) => ({ p, score: p.score(stats) })).sort((a, b) => b.score - a.score)[0];
  return best && best.score >= 1 ? best.p : BIG_DAY;
}
