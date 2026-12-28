# Solarcalc

A private, single-user web app with a Swedish UI for tracking how much of a home solar and battery setup has paid for itself. See [`CONTEXT.md`](CONTEXT.md) for the domain language and [issue #1](https://github.com/jingfee/solarcalc/issues/1) for the spec.

It is being built: so far it has the login, registering months and listing them with their gain, and the yearly prices, investments and adjustments on Inställningar. Översikt is still empty.

## Layout

A pnpm workspace with three packages:

- `frontend`: Angular app (Tailwind CSS, Vitest)
- `backend`: NestJS API under `/api`, which also serves the built frontend in production (SQLite with Drizzle, Vitest)
- `shared`: API types used by both. The backend may only `import type` from it, as it is not in the production image

## Development

Requires Node 22.22.3+ (see `.nvmrc`) and pnpm 12.

```bash
pnpm install
cp backend/.env.example backend/.env   # then fill in the login, see below
pnpm dev                               # backend on :3000, frontend on https://localhost:4200
```

The dev server proxies `/api` to the backend. It uses HTTPS with a self-signed certificate, so the browser warns once.

| Command              | What it does                                      |
| -------------------- | ------------------------------------------------- |
| `pnpm check`         | Lint, format check, type-check and all tests      |
| `pnpm test`          | Vitest in both apps                               |
| `pnpm typecheck`     | TypeScript (including Angular templates)          |
| `pnpm lint`          | ESLint                                            |
| `pnpm format`        | Prettier                                          |
| `pnpm build`         | Production build of frontend and backend          |
| `pnpm start`         | Run the built backend, serving the built frontend |
| `pnpm hash-password` | Make the value for `SOLARCALC_PASSWORD_HASH`      |

Migrations in `backend/src/db/migrations` run automatically on startup. After changing `backend/src/db/schema.ts`, run `pnpm --filter @solarcalc/backend exec drizzle-kit generate`.

The repository is public. Never commit `.env` files, database files or real figures, including in tests and screenshots.

## Configuration

The backend refuses to start unless the required variables are set and valid. Locally it reads `backend/.env` (git-ignored); variables already set in the shell take precedence, and relative paths are resolved from `backend/`.

| Variable                  | Meaning                                             |
| ------------------------- | --------------------------------------------------- |
| `DATA_DIR`                | Directory for the database and its backups          |
| `TIMEZONE`                | The owner's IANA time zone, e.g. `Europe/Stockholm` |
| `SOLARCALC_USERNAME`      | The owner's username for logging in                 |
| `SOLARCALC_PASSWORD_HASH` | scrypt hash of the owner's password (see below)     |
| `PORT`                    | Optional: the port to listen on (default 3000)      |

## Login

There is no registration: the one login comes from `SOLARCALC_USERNAME` and `SOLARCALC_PASSWORD_HASH`. Make the hash with `pnpm hash-password` (after `pnpm install`), which asks for the password without echoing it and prints a line like `scrypt:32768:8:1:…` to paste into the environment. Never put the password itself there.

A login lasts 400 days. After 5 failed logins within 15 minutes, further attempts are refused until the oldest is 15 minutes old; restarting the app also clears this. Changing the password does not end existing logins: logging out does.

## Deployment

Solarcalc is meant for the home network or a VPN, **behind HTTPS**: the session cookie is `Secure`, so logging in does not work over plain HTTP from another machine. Do not expose it to the internet.

The app can be installed from the browser (PWA). Away from the server it shows what it last fetched, up to 30 days old, and allows no changes; see [the ADR](docs/adr/0001-offline-is-read-only-from-saved-data.md). The service worker needs a certificate the browser trusts, and only production builds run it.

CI runs the checks on every pull request. Pushes to `main` run them again and then publish a linux/amd64 image to `ghcr.io/jingfee/solarcalc`, tagged `latest` and the commit SHA.

To run it, copy [`deploy/compose.example.yaml`](deploy/compose.example.yaml) to `compose.yaml` and [`deploy/.env.example`](deploy/.env.example) to `.env` next to it, fill in the values, and run `docker compose up -d`. Then point an HTTPS reverse proxy at port 3000. The database (`solarcalc.db`) and its backups are in the volume mounted at `/data`. The image runs as a non-root user and has a health check on `/api/health`. To build it locally: `docker build -t solarcalc .`

## GodEl's price

When the form is opened for the latest finished month, the backend reads the variable supply price for SE3 from [GodEl's price page](https://godel.se/elavtal-priser/forsta-elpriset/) and the Everviz tables it embeds. The requests carry nothing about you. If the page has changed or cannot be reached, the price is typed by hand.

## Backups

Every night at 03:00 in `TIMEZONE` the app writes a consistent copy of the database to `DATA_DIR/backups/solarcalc-<yyyy-mm-dd>.db` and keeps the latest 7. A failed backup is logged (`docker compose logs solarcalc`), leaves earlier ones as they are and is tried again the next night. Nothing is written while the app is stopped.

The backups are in the same volume as the database, so they do not survive losing the disk or the volume. To keep copies elsewhere, copy them out from time to time:

```bash
mkdir -p solarcalc-backups
docker compose cp solarcalc:/data/backups "./solarcalc-backups/$(date +%Y%m%d-%H%M%S)"
```

The copies hold your real figures, so keep them private.

## Restoring a backup

Restoring replaces the whole database: everything entered after the backup was made is lost. The commands are run next to `compose.yaml`.

1. Stop the app, and see which backups there are:

   ```bash
   docker compose stop solarcalc
   docker compose run --rm --no-deps solarcalc ls /data/backups
   ```

2. Put the one you want in place of the database. The current database is first moved to a `before-restore-<time>` directory. Change the date in the first line:

   ```bash
   docker compose run --rm --no-deps solarcalc sh -ec '
     backup=/data/backups/solarcalc-2026-01-31.db
     test -f "$backup"
     cd /data
     aside=before-restore-$(date +%Y%m%d-%H%M%S)
     mkdir "$aside"
     for file in solarcalc.db solarcalc.db-wal solarcalc.db-shm; do
       if [ -f "$file" ]; then mv "$file" "$aside/"; fi
     done
     cp "$backup" solarcalc.db
   '
   ```

3. Start the app again with `docker compose start solarcalc`, and check that the figures are right.

The `-wal` and `-shm` files belong to the old database, which is why they are moved away with it. Once you are satisfied, remove the `before-restore-*` directories.

### From a copy kept elsewhere

If the volume is lost, or the backup you want is only among your own copies, first put it back into the volume. Change the folder and the date in the `cp` line, and then follow the steps above:

```bash
docker compose run --rm --no-deps --user root -v "$PWD/solarcalc-backups:/copies:ro,z" solarcalc sh -ec '
  mkdir -p /data/backups
  cp /copies/20260201-120000/solarcalc-2026-01-31.db /data/backups/
  chown -R node:node /data/backups
'
```
