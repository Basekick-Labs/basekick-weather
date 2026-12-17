# Weather demo

Weather metrics for six cities, collected and charted. A Basekick dogfood app.

## Owner's choices (2026-12-17)

- **Cities:** six, every 10 minutes (about 860 OpenWeather calls a day): St. Louis, New York, San Francisco, London, Madrid, Buenos Aires.
- **Units:** both, with a toggle. Readings are stored metric; the page converts.
- **Storage:** Postgres. Managed Arc isn't open yet, so the owner chose not to wait. Moving to Arc later means the collector writes line protocol and the queries become Arc SQL.
- **The OpenWeather key** reaches the app only as `file:openweather` through `app env set`. It never appears in a command line, a log or this repo.

## Shape

Project `weather` (`prj_01ma2qtgpawc8kmztwr9rb3dny`), play org.

- **App `weather`** (small): Next.js 16, basekick.ai's look.
- **Postgres `weather-db`** (small): the `readings` table, keyed `(city, at)`, where `at` is the 10-minute slot. A retried run inserts nothing twice.
- **Task `collect`:** http, `*/10 * * * *`, `POST /_basekick/collect`, signed. Each city is fetched separately with a 10 s timeout. One failure doesn't stop the rest; a run where every city fails answers 502, so the task shows it.

## Rules

- **Freshness:** a city whose newest observation is older than 45 minutes shows "No recent data", never a stale temperature as current.
- **Charts:** buckets with `date_bin`: 10 minutes for 24 h, 1 hour for 7 days, 6 hours for 30 days. Average, plus min and max for the temperature band.
- **Retention:** rows older than 400 days are deleted on each run, at most about 350k rows.
- **Errors:** the key is never echoed. Errors name OpenWeather's status, never the request URL.

## Deployed (2026-12-17)

- **App:** `weather` (`app_01ma2rc09d4xvnkr3ge00w8y0n`), small, at https://weather-kta0.stl.basekick.dev.
- **Database:** `weather-db` (`db_01ma2rc20ptvcm0bq5ccjes5sf`), small, internal only, attached as `DATABASE_URL`. `OPENWEATHER_API_KEY` is set from `file:openweather`.
- **Task:** `collect` (`tsk_01ma2rdfzkrbd3pzfz70nab33c`), `*/10 * * * *`. A manual run at 19:46Z collected all six cities.

## Moved to Arc (2026-12-17, evening)

Managed Arc opened at 22:40Z, and the owner said go.

- **The database:** `weather-arc` (`db_01ma32tzcjbsn3r317ym4qjy5w`), medium, Arc 1.1498, internal only.
- **The app's env:** `ARC_URL` and `ARC_TOKEN`, set from shell variables. The token was never printed and is kept in the CLI secrets file `weather-arc-token`.
- **Writes:** line protocol to measurement `weather` in Arc database `weather`, tagged `city`. Ints for humidity, pressure, wind_deg, clouds, visibility and observed_at.
- **Arc doesn't upsert,** so a run whose 10-minute slot already has points writes nothing.
- **Reads:** Arc SQL with `time_bucket` and `QUALIFY row_number()`. The page shows Arc's own `execution_time_ms`.
- **The move:**
  - the first run against an empty Arc copies the Postgres history over;
  - each run also writes Postgres while `DATABASE_URL` is attached;
  - after a few clean runs, with the owner's OK, Postgres is detached and deleted.
- **Cost:** $16 a month (Arc $10 + app $5 + task $1).
