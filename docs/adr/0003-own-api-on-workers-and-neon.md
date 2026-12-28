# Our own API on Cloudflare Workers and Neon

The app talks only to our own Hono API on Cloudflare Workers, with PostgreSQL on Neon in an EU region. Direct database access from the app, as with Supabase, would put the rules in database policies, and the planned AI connector needs an API. Hono also runs on Node, so we can leave Workers if its free 10 ms CPU limit gets in the way.
