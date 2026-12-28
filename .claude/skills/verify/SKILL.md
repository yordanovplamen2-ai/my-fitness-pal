---
name: verify
description: Observe a change in the browser and at the API, locally or on the test site after a merge.
---

# Verify a change

## Locally

1. Run `npm start` in the background and wait until `curl -sf localhost:4200/api/welcome` succeeds, about 6 seconds.
2. Drive the app on http://localhost:4200 and the API on http://localhost:8787.
3. Press Ctrl+C, or send SIGINT to the process group that listens on 8787. Then run `npm run db:stop`.

## On the test site

1. Wait until the Checks run of the merge commit on `main` has passed, including `deploy-test`: `gh run list --branch main --commit <sha>`, then `gh run watch <id> --exit-status`.
2. Drive the app and the API on https://calorie-tracker-test.pyordanov.workers.dev, with the page command below. The first request after a pause takes longer, because Neon stops an idle database.
3. For a phone's layout, add `--window-size=412,915`. It does not replace a real phone.
4. Look through `gh run view <id> --log` for the database host, user and password. All must show as `***`.

The database can't be stopped here, so try its failures locally.

## Commands

- Page: `google-chrome --headless=new --user-data-dir=$(mktemp -d) --virtual-time-budget=6000 --screenshot=<file> <url>`, or `--dump-dom` in place of `--screenshot` for the HTML.
- `--virtual-time-budget` can catch PrimeNG animations midway: a message that looks collapsed may be fine.
- Theme: add `--blink-settings=preferredColorScheme=0` for dark, `1` for light.
- Local database: `docker compose exec -T db psql -U calories -c '<sql>'`.

## Worth trying

- Locally, stop the database with `docker compose stop db` while the API runs, then start it again.
- Open an unknown URL.
