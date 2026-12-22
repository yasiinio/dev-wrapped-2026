// Draws the sample posters and link previews in web/public. Run with: npm run web:images
import { mkdir, writeFile } from "node:fs/promises";
import { renderSvg } from "../dist/card.js";
import { PERSONAS } from "../dist/persona.js";
import { renderPng } from "../dist/png.js";
import { contributionStats } from "../dist/stats.js";

const out = new URL("public/", import.meta.url);
const byDate = new Map();
for (let day = 0; day < 365; day++) {
  const noise = Math.abs(Math.sin(day * 12.9898) * 43758.5453) % 1;
  byDate.set(new Date(Date.UTC(2026, 0, day + 1)).toISOString().slice(0, 10), Math.floor(noise * noise * 14 * (0.7 + day / 500)));
}
const base = contributionStats(byDate, 2026, "2026-12-31");
const traits = {
  weekend: { weekend: 0.44 }, "second-half": { paceChange: 2.4 }, "first-half": { paceChange: 0.4, firstHalf: 0.71 },
  streak: { longestStreak: 104, activeDays: 331 }, machine: contributionStats(new Map([...byDate].map(([day, n]) => [day, n * 3])), 2026, "2026-12-31"), quiet: { total: 24 },
};

const scaled = (svg, width, height) => svg.replace(/width="\d+" height="\d+"/, `width="${width}" height="${height}"`);
const lines = (rows, size, y, color) =>
  rows.map((row, i) => `<text x="72" y="${y + i * size * 0.98}" font-size="${size}" font-weight="700" letter-spacing="${-size * 0.03}" fill="${color}">${row}</text>`).join("");

/** Link previews carry no numbers, because one image serves everyone with that headline. */
function preview({ bg, ink, high }, rows, below) {
  const size = Math.min(118, Math.floor(1000 / (Math.max(...rows.map((r) => r.length)) * 0.57)));
  const rays = base.days.map((n, i) => {
    const angle = (i / 365) * 2 * Math.PI;
    const at = (r) => `${(1130 + r * Math.cos(angle)).toFixed(1)} ${(560 + r * Math.sin(angle)).toFixed(1)}`;
    return `<path d="M${at(150)}L${at(156 + Math.sqrt(n) * 38)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Space Grotesk">
<rect width="1200" height="630" fill="${bg}"/><g stroke="${high}" stroke-width="3" stroke-linecap="round" opacity="0.55">${rays}</g>
${lines(rows, size, 90 + size * 0.75, ink)}
<text x="72" y="556" font-size="40" font-weight="500" fill="${ink}">${below}</text></svg>`;
}

const xml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
await Promise.all(["cards", "og"].map((dir) => mkdir(new URL(dir, out), { recursive: true })));
for (const persona of PERSONAS) {
  const stats = { ...base, ...traits[persona.id] };
  await writeFile(new URL(`og/${persona.id}.png`, out), renderPng(preview(persona.palette, persona.copy(stats).title.map(xml), "My 2026 on GitHub. What&#39;s yours?")));
  if (["machine", "second-half", "weekend", "streak", "big-day"].includes(persona.id)) {
    await writeFile(new URL(`cards/${persona.id}.png`, out), renderPng(scaled(renderSvg(stats, "@you", persona), 540, 675)));
  }
}
await writeFile(new URL("og/home.png", out), renderPng(preview({ bg: "#FF5A2B", ink: "#1D0906", high: "#FFF1D6" }, ["What kind of", "developer were", "you in 2026?"], "Your GitHub year, as one poster.")));
