# Views analytics deployment

Umami runs in the production Compose project on the existing VPS. Its PostgreSQL data is in the separate `umami_data` volume. The dashboard listens only on `127.0.0.1:3003` on the VPS; Caddy exposes only `/stats/script.js` and `/stats/api/send` on the public site. The admin Views page calls Umami from the API container using a private API key.

## Production status

Umami's database and application are running. The default password has been replaced. The website ID and private API key are in `backend/.env` on the VPS. The Umami administrator password is in `/srv/backpagenew/umami-admin-password` with owner-only permissions. Retrieve it over SSH when needed, then change it in Umami Settings → Security. Do not paste the password or API key into chat or commit either file.

## Rebuild setup on a new VPS

From `/srv/backpagenew/app` on the VPS, add these values to `backend/.env`. Generate each secret separately with `openssl rand -hex 32`; do not copy the examples. Keep the file private and never commit it.

```dotenv
UMAMI_DB_PASSWORD=<random hex value>
UMAMI_APP_SECRET=<different random hex value>
```

After the deployment has pulled this code, start the analytics profile in the existing `app` Compose project:

```sh
sudo docker compose -p app -f docker-compose.production.yml --env-file backend/.env --profile analytics up -d umami-db umami
sudo docker compose -p app -f docker-compose.production.yml --env-file backend/.env --profile analytics ps umami-db umami
```

From your computer, open a private SSH tunnel:

```powershell
ssh -i "$env:USERPROFILE\.ssh\backpagenew-codex" -L 3003:127.0.0.1:3003 backpagenew@192.255.228.253
```

Keep that terminal open and visit `http://localhost:3003`. On a new installation, sign in with Umami's initial `admin` / `umami` credentials and **change the password immediately**. In Umami, create a website named BackpageNew with domain `backpagenew.com`. Copy its website ID. Under Settings → API keys create a private key for the API integration. Add both to `backend/.env` on the VPS:

```dotenv
UMAMI_WEBSITE_ID=<website UUID>
UMAMI_API_KEY=<private API key>
```

The private key stays in the API container. The website ID is public and is built into the public frontend. Rebuild and recreate the frontend and API after adding these values, then recreate Caddy for the new `/stats` proxy route:

```sh
C="sudo docker compose -p app -f docker-compose.production.yml --env-file backend/.env --profile backend --profile admin --profile analytics"
$C build frontend api migrate
$C up -d --no-deps --force-recreate migrate
$C up -d --no-deps --force-recreate frontend api
$C up -d --no-deps --force-recreate caddy
$C ps
```

Verify `/stats/script.js` loads, open a public browse page, and check Umami's realtime view and Admin → Views. Grant the manager `Views` permission under Admin → Team if needed. The tracker excludes query strings and fragments; this avoids recording account links and tokens. The Views page shows a setup state until the website ID and API key are present.

For normal deployments, include `--profile analytics` so its services remain in the Compose project. Do not run `down -v` or delete `umami_data`.
