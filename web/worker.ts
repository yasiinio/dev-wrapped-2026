import { renderSvg } from "../src/card.js";
import { fetchContributions, GitHubError, normalizeUsername } from "../src/github.js";
import { pickPersona } from "../src/persona.js";
import { contributionStats } from "../src/stats.js";
import { homePage, posterPage } from "./page.js";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const YEAR = 2026;
// Short, so people who turn on private contributions soon see the new number.
const CACHE_SECONDS = 300;

const SECURITY = {
  // The poster is an inline SVG. Downloading it draws that SVG on a canvas from a blob.
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

function html(body: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...SECURITY, ...headers } });
}

async function poster(input: string, url: URL): Promise<Response> {
  try {
    const username = normalizeUsername(input);
    // Cloudflare keeps GitHub's answer for a few minutes, so a popular poster costs GitHub one request.
    const cache = { cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": CACHE_SECONDS, "404": 60, "500-599": 0 } } };
    const days = await fetchContributions(username, YEAR, cache as RequestInit);
    const today = new Date().toISOString().slice(0, 10);
    const stats = contributionStats(days, YEAR, today < `${YEAR}-12-31` ? today : `${YEAR}-12-31`);
    if (!stats.total) {
      return html(homePage(url, `@${username} has no public contributions in ${YEAR}.`, username), 404);
    }
    const persona = pickPersona(stats);
    const svg = renderSvg(stats, `@${username}`, persona, url.host);
    return html(posterPage(url, username, stats, persona, svg), 200, {
      "cache-control": `public, max-age=${CACHE_SECONDS}`,
      // People share their own poster. Search engines should not list everyone's.
      "x-robots-tag": "noindex",
    });
  } catch (error) {
    if (!(error instanceof GitHubError)) throw error;
    return html(homePage(url, error.message), error.status);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const url = new URL(request.url);
    if (url.pathname === "/") {
      const typed = url.searchParams.get("u");
      if (typed === null) return html(homePage(url), 200, { "cache-control": "public, max-age=300" });
      try {
        return Response.redirect(`${url.origin}/${normalizeUsername(typed)}`, 302);
      } catch (error) {
        return html(homePage(url, error instanceof Error ? error.message : "That is not a GitHub username"), 400);
      }
    }
    const username = /^\/@?([\w-]+)\/?$/.exec(url.pathname)?.[1];
    return username ? poster(username, url) : env.ASSETS.fetch(request);
  },
};
