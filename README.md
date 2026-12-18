# The Trequartista

Football scores, fixtures, league tables, squads and player profiles for Europe's top leagues.

- **Site:** `public/` (plain HTML, CSS and JavaScript, light and dark mode)
- **API proxy:** `src/worker.js`, a Cloudflare Worker that calls [football-data.org](https://www.football-data.org), keeps the API key secret and caches answers to stay inside the free plan's 10 requests a minute.

## Setup

1. Get a free API key at football-data.org.
2. Deploy this repo as a Cloudflare Worker (Workers & Pages → Create → Import a repository).
3. In the Worker's **Settings → Variables and Secrets**, add a secret named `FOOTBALL_DATA_KEY` with your key.

## Run locally

```
npx wrangler dev
```
Put your key in a `.dev.vars` file as `FOOTBALL_DATA_KEY=yourkey` (this file is ignored by git).
