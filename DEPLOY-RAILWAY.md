# Deploy BrainBlitz on Railway

One Railway service runs the whole game (pages + API + live games) and a Railway Postgres database stores accounts and quizzes.
Everything is on one address, so there is no CORS setup and no Netlify needed.

## Steps
1. Push this folder to a GitHub repository.
2. On railway.com: **New Project → Deploy from GitHub repo** and pick it. Railway finds `railway.json` and the `Dockerfile` automatically.
3. In the same project: **+ New → Database → Add PostgreSQL**.
4. Open the BrainBlitz service → **Variables** and add:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`  (a reference to the database; `postgres://` addresses are handled)
   - `JWT_SECRET` = a random string of 32+ characters (for example the output of `openssl rand -hex 32`)
   - `SERVE_FRONTEND` is already set to `1` by the Dockerfile. Leave `ALLOWED_ORIGINS` empty (same address).
5. Service → **Settings → Networking → Generate Domain**. Open it: that address is the landing page, and the host lobby's QR code points phones to it.
6. Check `https://<your-domain>/health`: it should answer `{"status":"ok","database":"connected"}`.

Tables are created on first start and missing columns are added automatically.

## If the deploy fails
- **Start command:** `railway.json` sets it to `python start.py`, which reads Railway's port itself and overrides anything saved in the dashboard. If you ever see `'$PORT' is not a valid integer`, a custom start command is being used: clear it in Settings → Deploy, or set it to `python start.py`.
- Healthcheck failures: open the deploy logs; a missing `DATABASE_URL` or `JWT_SECRET` shows up there as a clear message.

## Rules to keep
- **Keep replicas at 1** (already in `railway.json`). Live games are held in memory, so two copies would split a class in half.
- A deploy or restart ends games in progress (saved accounts, coins and quizzes stay).
- Never put `JWT_SECRET` or the database address in a file in the repo.

## Updating
Push to the connected branch; Railway rebuilds and redeploys.

## Using Netlify for the pages instead (optional)
Not needed. If you ever split them: keep this service, set `ALLOWED_ORIGINS` to the Netlify address, and use `netlify.toml` as before.
