---
name: verify
description: Run the app locally and observe a change in the browser and at the API.
---

# Verify a change

1. Run `npm start` in the background and wait until `curl -sf localhost:4200/api/welcome` succeeds, about 6 seconds.
2. Drive the app on http://localhost:4200 and the API on http://localhost:8787.
3. Press Ctrl+C, or send SIGINT to the process group that listens on 8787. Then run `npm run db:stop`.

## Commands

- Page: `google-chrome --headless=new --user-data-dir=$(mktemp -d) --virtual-time-budget=6000 --screenshot=<file> http://localhost:4200`, or `--dump-dom` in place of `--screenshot` for the HTML.
- `--virtual-time-budget` can catch PrimeNG animations midway: a message that looks collapsed may be fine.
- Theme: add `--blink-settings=preferredColorScheme=0` for dark, `1` for light.
- Database: `docker compose exec -T db psql -U calories -c '<sql>'`.

## Worth trying

- Stop the database with `docker compose stop db` while the API runs, then start it again.
- Open an unknown URL.
