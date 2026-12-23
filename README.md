# dev-wrapped-2026

Your year in git, as one poster you can share. Every card gets its own headline, colors and shape from your activity.

<img src="docs/sample.png" width="420" alt="Sample card with made-up data. Headline: I code when you sleep. Below it, a ring with one ray for each day of 2026 around the total, 1,030 commits">

**[Make yours in the browser](https://dev-wrapped.yasin-olgun.workers.dev)**: type a GitHub username, no login and nothing to install.

## Run it on your computer

Needs [Node](https://nodejs.org) 22 or later.

```
npx dev-wrapped-2026
```

It asks for your GitHub username and writes `dev-wrapped-2026.png`. No login needed. There are two ways to make a card:

| | From your GitHub profile | From folders on your computer |
| --- | --- | --- |
| Command | `npx dev-wrapped-2026 --github octocat` | `npx dev-wrapped-2026 ~/code ~/work` |
| Counts | Contributions: commits, pull requests, issues and reviews | Your commits, from any git host |
| Private work | Only if your profile shows private contributions (**Contribution settings**, above the calendar) | Yes |
| Busiest hour, top language | No | Yes |
| Network | One request to github.com | None |

To see a card made from sample data, add `--sample`.

| Option | Meaning |
| --- | --- |
| `--github <username>` | Make the card from this GitHub profile |
| `--email <email>` | With folders, also count commits by this author email. Repeatable. Your configured git emails are always counted. |
| `--name <text>` | Name at the top of the card. By default it is your GitHub username, if known. With folders, that means your git email is a GitHub `noreply` address. Use `--name ""` for none. |
| `--out <file>` | Output file |
| `--no-open` | Do not open the card when it is ready |

## Which card will you get?

<img src="docs/gallery.png" width="760" alt="The 11 possible cards, each with its own headline and colors">

The headline comes from whatever stands out most in your year: late nights, early mornings, weekends, office hours, a long streak, a stronger half of the year, very full days or many languages. If nothing does, it is about your biggest day. Headlines about hours or languages need folders. The thresholds are in [src/persona.ts](src/persona.ts).

The ring has one ray for each day, clockwise from January 1 at the top. Longer rays mean busier days, on a square root scale.

## Privacy

With folders, nothing leaves your computer. With a GitHub username, the tool makes one request to github.com for your public profile calendar, and sends only the username. The card shows only numbers, dates, weekdays, your top language and, when known, your GitHub username: no repository names, commit messages or emails. The terminal output does show your emails.

## How it counts

From GitHub, the total and the days are the ones on your profile. That calendar is not an official API, so if GitHub changes the page, the tool stops with a message instead of drawing a wrong card.

From folders:

- Every one of your non-merge commits counts, whatever its message.
- Commits are read from local and remote-tracking branches and dated by author date. Stashes are left out.
- Commits with the same author date and message count once, so rebases and second clones do not inflate the total.
- Hours and days follow the clock of the machine that made each commit.
- The top language is the one touched by the most commits, not the most lines.

## Development

```
npm install
npm test
node dist/cli.js --sample
```

The website in `web/` makes the same poster in the browser. It is a Cloudflare Worker that reuses the code in `src/`.

| Command | What it does |
| --- | --- |
| `npm run web` | Run the website at `http://localhost:8787` |
| `npm run web:check` | Type-check it |
| `npm run web:images` | Redraw the sample posters and link previews |

## License

MIT. The bundled Space Grotesk font is under the [SIL Open Font License](assets/fonts/OFL.txt).
