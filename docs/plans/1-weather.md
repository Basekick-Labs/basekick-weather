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
