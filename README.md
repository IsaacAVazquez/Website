# isaacvazquez.com

This is my personal site, and it's also where I build and run the tools I wanted for myself, from fantasy football to investment research. Everything here is live at [isaacvazquez.com](https://isaacvazquez.com).

[![Weekly fantasy football rankings, grouped into tiers with the spread of expert opinion for each player](docs/images/fantasy-weekly-board.png)](https://isaacvazquez.com/fantasy-football/weekly)

## Where to start

### [Fantasy football](https://isaacvazquez.com/fantasy-football)

This is the one I'd open first. It has rankings grouped into tiers, draft rooms, a mock draft, a trade calculator, and weekly and waiver boards once the season starts. The rankings come from FantasyPros expert consensus, and an automated job refreshes them daily from July into early January. The formulas and their limits are written up in the [draft model](docs/FANTASY_DRAFT_MODEL.md).

### [Investment research](https://isaacvazquez.com/investments)

A workspace for tracking positions, comparing two stocks side by side, and planning for retirement with a projection that runs many simulated markets. It's for learning and isn't financial advice.

### [Before You Buy](https://isaacvazquez.com/investments/before-you-buy)

A product concept for the moment right before a trade, when the question is what one more stock would do to the portfolio you already have. You edit a portfolio and compare two purchases of the same amount. It's an independent concept for Google Finance and isn't affiliated with Google.

### [Interchange IQ](https://isaacvazquez.com/fintech-tools/interchange-iq)

A calculator that compares what six payment processors would charge a business online and in person, using dated published rates and including the monthly plan fees.

The [dashboards page](https://isaacvazquez.com/dashboards) lists the rest, and I write about how I built many of them in [Writing](https://isaacvazquez.com/writing).

## How it's built

The site is Next.js 16, React 19, and TypeScript, with Tailwind CSS for styling and D3 for charts, and it's hosted on Netlify. Most dashboards read a data file saved in this repo, and scheduled GitHub Actions jobs refresh those files. If a source is down or sends back nothing, the job keeps the last good file, so a page may be a little behind but it doesn't go blank. Jest and Playwright cover the tests.

## Run it locally

You need Node 22.12 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Then open `http://localhost:3000`.

## More documentation

The [repository guide](docs/REPOSITORY_GUIDE.md) has every route, command, and environment variable. [`ARCHITECTURE.md`](ARCHITECTURE.md) covers how the pieces fit together, and [`docs/README.md`](docs/README.md) is the index of everything else. If you're a coding agent, start with [`AGENTS.md`](AGENTS.md).

## Security

Found a vulnerability? Please do not open a public issue. See [`SECURITY.md`](SECURITY.md) for the disclosure process. Day-to-day operational notes (secrets, the public API surface, deployment hygiene) live in [`docs/SECURITY.md`](docs/SECURITY.md). The site has no authenticated surface, since the `/admin` page and NextAuth were removed on 2026-10-02.

## License and use

This repository is published primarily as a personal portfolio. Source code is provided for reference and evaluation; it is not licensed for redistribution or commercial reuse. Written content under `content/`, project copy, brand assets, and resume material are © Isaac Vazquez and reserved. Reach out via [/contact](https://isaacvazquez.com/contact) before reusing anything beyond small, attributed code excerpts.
