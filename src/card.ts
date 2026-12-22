import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { pickPersona, type Persona } from "./persona.js";
import type { Stats } from "./stats.js";

const W = 1080;
const H = 1350;
const M = 72;

const escape = (s: string) =>
  s.replace(/[\x00-\x1f]/g, "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function mix(from: string, to: string, t: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * t).toString(16).padStart(2, "0"))
    .join("")}`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekday = (day: number | null) => (day === null ? "–" : (WEEKDAYS[day] ?? "–"));

/** Largest size up to `max` at which the text fits, from Space Grotesk's average glyph width. */
const fit = (value: string, width: number, max: number, em = 0.6) => Math.min(max, Math.floor(width / (value.length * em)));

export function renderSvg(stats: Stats, name?: string, persona: Persona = pickPersona(stats)): string {
  const { bg, ink, muted, low, high } = persona.palette;
  const { title, proof } = persona.copy(stats);
  const number = (n: number) => n.toLocaleString("en-US");
  const text = (x: number, y: number, size: number, value: string, fill: string, extra = "") =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${escape(value)}</text>`;
  const bold = 'font-weight="700"';
  const middle = 'text-anchor="middle"';

  // One ray per day, clockwise from January 1 at the top.
  const cx = W / 2;
  const cy = 780;
  const inner = 176;
  const reach = 152;
  const yearDays = (Date.UTC(stats.year + 1, 0, 1) - Date.UTC(stats.year, 0, 1)) / 86_400_000;
  const point = (day: number, r: number) => {
    const angle = (day / yearDays) * 2 * Math.PI - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(1)} ${(cy + r * Math.sin(angle)).toFixed(1)}`;
  };
  const max = Math.max(1, ...stats.days);
  const rays = stats.days
    .map((n, day) => {
      // Square root, so one huge day does not flatten the rest of the year.
      const strength = Math.sqrt(n / max);
      const color = n ? mix(low, high, strength) : low;
      const length = n ? 14 + strength * (reach - 14) : 3;
      return `<path d="M${point(day + 0.5, inner)}L${point(day + 0.5, inner + length)}" stroke="${color}" stroke-width="${n ? 3.2 : 1.6}"/>`;
    })
    .join("");
  const months = Array.from({ length: 12 }, (_, i) => {
    const mid = (Date.UTC(stats.year, i, 15) - Date.UTC(stats.year, 0, 1)) / 86_400_000;
    const [x = 0, y = 0] = point(mid, inner + reach + 26).split(" ").map(Number);
    const label = new Date(Date.UTC(stats.year, i, 1)).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    return text(x, y + 7, 21, label, muted, middle);
  }).join("");

  const count = number(stats.total);
  const facts: [string, string][] = [
    [number(stats.longestStreak), "day streak"],
    [number(stats.activeDays), "active days"],
    ...(stats.busiestHour === null
      ? ([
          [number(max), "on my biggest day"],
          [weekday(stats.busiestWeekday), "busiest weekday"],
        ] as [string, string][])
      : ([
          [`${String(stats.busiestHour).padStart(2, "0")}:00`, "busiest hour"],
          [stats.topLanguage ?? "–", "top language"],
        ] as [string, string][])),
  ];
  const columns = [M, M + 205, M + 430, M + 670];
  const factRow = facts
    .map(([value, label], i) =>
      text(columns[i] ?? M, 1192, fit(value, 260, 46), value, ink, bold) + text(columns[i] ?? M, 1224, 22, label, muted))
    .join("");

  const titleSize = Math.min(...title.map((line) => fit(line, W - 2 * M, 124, 0.57)));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Space Grotesk" font-weight="500">
<rect width="${W}" height="${H}" fill="${bg}"/>
${text(M, 68, 28, name ? `${name} · My year in git` : "My year in git", muted)}
${text(W - M, 68, 28, String(stats.year), ink, `${bold} text-anchor="end"`)}
${title.map((line, i) => text(M - 6, 204 + i * titleSize * 0.93, titleSize, line, ink, `${bold} letter-spacing="${-titleSize * 0.03}"`)).join("")}
${text(M, 204 + titleSize * 0.93 + 68, fit(proof, W - 2 * M, 33, 0.54), proof, ink)}
<g stroke-linecap="round">${rays}</g>
${months}
${text(cx, cy + 22, fit(count, 290, 104, 0.62), count, ink, `${bold} ${middle} letter-spacing="-2"`)}
${text(cx, cy + 62, 30, stats.total === 1 ? stats.unit : `${stats.unit}s`, muted, middle)}
${factRow}
<rect y="1262" width="${W}" height="88" fill="${ink}"/>
${text(M, 1318, 34, "What's yours?", bg, bold)}
${text(W - M, 1317, 26, "dev-wrapped-2026", bg, 'text-anchor="end"')}
</svg>`;
}

export function renderPng(svg: string): Buffer {
  const font = (file: string) => fileURLToPath(new URL(`../assets/fonts/${file}`, import.meta.url));
  return new Resvg(svg, {
    font: {
      fontFiles: [font("SpaceGrotesk_500Medium.ttf"), font("SpaceGrotesk_700Bold.ttf")],
      loadSystemFonts: false,
      defaultFontFamily: "Space Grotesk",
    },
  }).render().asPng();
}
