import { counted, type Persona } from "../src/persona.js";
import type { Stats } from "../src/stats.js";

const REPO = "https://github.com/yasiinio/dev-wrapped-2026";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Page {
  url: URL;
  title: string;
  description: string;
  image: string;
  body: string;
  style?: string;
}

const layout = ({ url, title, description, image, body, style = "" }: Page) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${escape(url.origin + url.pathname)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${escape(`${url.origin}/og/${image}.png`)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/SpaceGrotesk_700Bold.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/style.css">
<script src="/app.js" defer></script>
</head>
<body${style ? ` style="${escape(style)}"` : ""}>
${body}
<footer>
<p>Made from your public GitHub profile. Not affiliated with GitHub. Profiles are cached for a few minutes and not stored after that.</p>
<p><a href="${REPO}">Source code</a></p>
</footer>
</body>
</html>`;

const form = (button: string) => `<form action="/" method="get">
<label for="u">GitHub username</label>
<div class="field">
<span aria-hidden="true">@</span>
<input id="u" name="u" required maxlength="40" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="octocat">
<button type="submit">${button}</button>
</div>
</form>`;

const SAMPLES: [string, string][] = [
  ["machine", "Am I even human?"],
  ["second-half", "I was just warming up"],
  ["weekend", "Weekend? What weekend?"],
  ["streak", "I couldn't stop"],
  ["big-day", "One day I went all in"],
];

/** GitHub hides private work by default, so most people with a day job see a low number at first. */
const privateHelp = (username: string) => `<ol>
<li>Open <a href="https://github.com/${escape(username)}" target="_blank" rel="noopener">your GitHub profile</a> while signed in.</li>
<li>Above the green squares, click <strong>Contribution settings</strong>, then <strong>Private contributions</strong>.</li>
<li>Wait about five minutes, then try again here.</li>
</ol>
<p>Others only see how many contributions you made each day, not the details.</p>`;

/** `emptyUser` is someone whose public calendar has nothing in it. They get the steps to fix that. */
export function homePage(url: URL, error?: string, emptyUser?: string): string {
  return layout({
    url,
    title: "What kind of developer were you in 2026?",
    description: "Type a GitHub username and get your year as a poster. No login, no install.",
    image: "home",
    body: `<main class="home">
<section>
<h1>What kind of developer were you in 2026?</h1>
<p class="lead">Your GitHub year, as one poster. No login, no install.</p>
${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}
${emptyUser ? `<div class="help"><p><strong>Work in private repositories?</strong> GitHub hides it until you turn it on:</p>\n${privateHelp(emptyUser)}</div>` : ""}
${form("Show me")}
</section>
<ul class="samples" aria-label="Sample posters">
${SAMPLES.map(([id, title]) => `<li><img src="/cards/${id}.png" width="540" height="675" alt="Sample poster: ${escape(title)}"></li>`).join("\n")}
</ul>
</main>`,
  });
}

/** Below this, the steps for private work start out open. */
const LOW = 100;

const days = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function posterPage(url: URL, username: string, stats: Stats, persona: Persona, svg: string): string {
  const { title, proof } = persona.copy(stats);
  const headline = title.join(" ");
  const address = `${url.origin}/${username}`;
  const sentence = /[.?!]$/.test(headline) ? headline : `${headline}.`;
  const post = `${sentence} ${counted(stats.total, stats)} in ${stats.year}. What's yours?`;
  const { bg, ink, muted } = persona.palette;
  return layout({
    url,
    title: `@${username}: ${headline}`,
    description: `${proof} See what kind of developer you were in ${stats.year}.`,
    image: persona.id,
    style: `--bg:${bg};--ink:${ink};--muted:${muted}`,
    body: `<main class="result">
<h1 class="hidden">@${escape(username)}: ${escape(headline)}</h1>
<div class="poster" role="img" aria-label="Poster: ${escape(`${sentence} ${proof} ${counted(stats.total, stats)}, ${days(stats.activeDays, "active day")}, longest streak ${days(stats.longestStreak, "day")}.`)}">${svg}</div>
<section>
<h2>Is this you?</h2>
<div class="actions">
<a class="button" href="https://x.com/intent/post?${escape(new URLSearchParams({ text: post, url: address }).toString())}" target="_blank" rel="noopener">Post on X</a>
<button type="button" id="download" data-name="dev-wrapped-${escape(username)}.png">Download image</button>
<button type="button" id="share" data-text="${escape(post)}" data-url="${escape(address)}" hidden>Share image</button>
</div>
<p id="status" role="status"></p>
<details class="help"${stats.total < LOW ? " open" : ""}>
<summary>Number too low?</summary>
<p>GitHub hides work in private repositories until you turn it on:</p>
${privateHelp(username)}
</details>
<h2>Now try a friend</h2>
${form("Show me")}
</section>
</main>`,
  });
}
