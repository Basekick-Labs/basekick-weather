# Weather demo

Weather for six cities (St. Louis, New York, San Francisco, London, Madrid, Buenos Aires), collected every 10 minutes into [Arc](https://basekick.ai/docs/databases#arc), a time-series database, and charted. A demo app running on [Basekick](https://basekick.ai):

- **Collect:** a Basekick http task calls `POST /_basekick/collect` every 10 minutes. The app fetches [OpenWeather](https://openweathermap.org)'s current weather for each city and writes one point per city to Arc, in line protocol.
- **Show:**
  - The home page has each city's conditions, its 24-hour high and low, and a sparkline.
  - A city page charts temperature, humidity and wind over 24 hours, 7 days or 30 days, and shows the Arc SQL that read them (`time_bucket`), with Arc's own query time.
  - °C and °F, remembered per visitor.

## Build yours on Basekick

This app is one app, one Arc database and a scheduled task. Your coding agent can ship the same on Basekick: apps, Postgres, Redis, Arc and scheduled tasks, from the CLI or its MCP server.

**[Get early access at basekick.ai](https://basekick.ai/#early-access)**, then read [the docs](https://basekick.ai/docs) to deploy your first app.

## Environment

| Variable | Set by |
|---|---|
| `ARC_URL`, `ARC_TOKEN` | the Arc database's internal URL and token, printed once by `basekick db create --engine arc`: `basekick app env set <app> --var ARC_URL=env:ARC_URL --var ARC_TOKEN=env:ARC_TOKEN` (from your shell's variables, never the command line) |
| `BASEKICK_DB_CA_FILE` | Basekick: the region's CA, which the Arc client verifies TLS against |
| `DATABASE_URL` | optional: a Postgres (`basekick db attach`). While it's set, each run also writes there, and a first run against an empty Arc copies its history over. This is how the app moved from Postgres to Arc. |
| `OPENWEATHER_API_KEY` | `basekick app env set --var OPENWEATHER_API_KEY=file:openweather`: a secret file, never typed on a command line |
| `BASEKICK_TASK_SECRET`, `BASEKICK_APP_ID` | Basekick, at each deploy; they verify the collector task's calls |

The task: `task create --app <app> --name collect --schedule "*/10 * * * *" --path /_basekick/collect`.

## Run locally

```sh
docker run -d --rm --name wx-arc -p 58000:8000 -e ARC_AUTH_ENABLED=false ghcr.io/basekick-labs/arc:nightly-20261217
ARC_URL=http://localhost:58000 ARC_TOKEN=dev OPENWEATHER_API_KEY=… npm run dev
```
