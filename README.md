# dev-wrapped-2026

Your year in git, as one poster you can share. Every card gets its own headline, colors and shape from your commits.

<img src="docs/sample.png" width="420" alt="Sample card with made-up data. Headline: I code when you sleep. Below it, a ring with one ray for each day of 2026 around the total, 1,030 commits">

## Run it

Needs [Node](https://nodejs.org) 22 or later and git.

```
npx dev-wrapped-2026 ~/code
```

Replace `~/code` with the folder that holds your repositories. It searches the folder for git repositories and writes `dev-wrapped-2026.png`. To see a card without reading any repository, add `--sample`.

| Option | Meaning |
| --- | --- |
| `--email <email>` | Also count commits by this author email. Repeatable. Your configured git emails are always counted. |
| `--name <text>` | Name at the top of the card. By default it is your GitHub username, if you use a GitHub `noreply` email in git. Use `--name ""` for none. |
| `--out <file>` | Output file |
| `--no-open` | Do not open the card when it is ready |

## Which card will you get?

<img src="docs/gallery.png" width="760" alt="The 11 possible cards, each with its own headline and colors">

The headline comes from whatever stands out most in your year: late nights, early mornings, weekends, office hours, a long streak, a stronger half of the year, very full days or many languages. If nothing does, it is about your biggest day. The thresholds are in [src/persona.ts](src/persona.ts).

The ring has one ray for each day, clockwise from January 1 at the top. Longer rays mean more commits, on a square root scale.

## Privacy

The tool makes no network requests. The card shows only numbers, dates, your top language and, when known, your GitHub username: no repository names, commit messages or emails. The terminal output does show your emails.

## How it counts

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

## License

MIT. The bundled Space Grotesk font is under the [SIL Open Font License](assets/fonts/OFL.txt).
