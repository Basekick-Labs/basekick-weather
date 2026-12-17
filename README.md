# Weather demo

Weather for six cities (St. Louis, New York, San Francisco, London, Madrid, Buenos Aires), collected every 10 minutes and charted. A demo app running on [Basekick](https://basekick.ai):

- **Collect:** a Basekick http task calls `POST /_basekick/collect` every 10 minutes. The app fetches [OpenWeather](https://openweathermap.org)'s current weather for each city and stores one row per city in Postgres.
- **Show:**
  - The home page has each city's conditions, its 24-hour high and low, and a sparkline.
  - A city page charts temperature, humidity and wind over 24 hours, 7 days or 30 days, and shows the SQL that read them.
  - °C and °F, remembered per visitor.

## Build yours on Basekick

This app is one app, one Postgres and a scheduled task. Your coding agent can ship the same on Basekick: apps, Postgres and scheduled tasks, from the CLI or its MCP server.

**[Get early access at basekick.ai](https://basekick.ai/#early-access)**, then read [the docs](https://basekick.ai/docs) to deploy your first app.

## Environment

| Variable | Set by |
|---|---|
| `DATABASE_URL` | `basekick db attach` |
| `OPENWEATHER_API_KEY` | `basekick app env set --var OPENWEATHER_API_KEY=file:openweather`: a secret file, never typed on a command line |
| `BASEKICK_TASK_SECRET`, `BASEKICK_APP_ID` | Basekick, at each deploy; they verify the collector task's calls |

The task: `task create --app <app> --name collect --schedule "*/10 * * * *" --path /_basekick/collect`.

## Run locally

```sh
docker run -d --rm --name wx-pg -e POSTGRES_PASSWORD=pw -p 55434:5432 postgres:17-alpine
DATABASE_URL=postgres://postgres:pw@localhost:55434/postgres OPENWEATHER_API_KEY=… npm run dev
# optional: 30 days of invented history, localhost only
DATABASE_URL=postgres://postgres:pw@localhost:55434/postgres node scripts/seed-dev.mjs
```
