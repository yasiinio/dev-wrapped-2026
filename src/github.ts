const LABEL = /^No contributions|^([\d,]+) contributions?/;

/** `status` is the HTTP status that fits the problem, for the website. */
export class GitHubError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function normalizeUsername(input: string): string {
  const username = input.trim().replace(/^@/, "");
  if (!/^[a-z\d](?:[a-z\d_-]{0,38})$/i.test(username)) throw new GitHubError(`"${input}" is not a GitHub username`, 400);
  return username;
}

/** Reads contributions per day out of the calendar on a GitHub profile. */
export function parseCalendar(html: string, year: number): Map<string, number> {
  const dates = new Map<string, string>();
  for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date=[^>]*>/g)) {
    const date = /\bdata-date="(\d{4}-\d\d-\d\d)"/.exec(cell)?.[1];
    const id = /\bid="([^"]+)"/.exec(cell)?.[1];
    if (date?.startsWith(`${year}-`) && id) dates.set(id, date);
  }
  const days = new Map<string, number>();
  for (const [, id = "", label = ""] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)</g)) {
    const date = dates.get(id);
    const match = LABEL.exec(label.trim());
    if (date && match) days.set(date, Number((match[1] ?? "0").replaceAll(",", "")));
  }
  // The page is not an official API. Fail loudly instead of drawing a wrong card.
  const heading = /([\d,]+)\s+contributions?\s+in\s+\d{4}/.exec(html)?.[1];
  const sum = [...days.values()].reduce((a, b) => a + b, 0);
  if (days.size < 365 || heading === undefined || Number(heading.replaceAll(",", "")) !== sum) {
    throw new GitHubError("GitHub's profile page has changed, so this version cannot read it.", 502);
  }
  return days;
}

/** The only network request in this tool. It sends the username and nothing else. */
export async function fetchContributions(username: string, year: number, init: RequestInit = {}): Promise<Map<string, number>> {
  const url = `https://github.com/users/${encodeURIComponent(username)}/contributions?from=${year}-01-01&to=${year}-12-31`;
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: { "user-agent": "dev-wrapped" }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new GitHubError("Could not reach GitHub. Try again in a moment.", 502);
  }
  if (response.status === 404) throw new GitHubError(`GitHub has no user called ${username}`, 404);
  if (response.status === 429) throw new GitHubError("GitHub is limiting requests right now. Try again in a few minutes.", 503);
  if (!response.ok) throw new GitHubError(`GitHub answered with an error (${response.status}). Try again later.`, 502);
  return parseCalendar(await response.text(), year);
}
