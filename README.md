# Solarcalc

A private, single-user web app with a Swedish UI for tracking how much of a home solar and battery setup has paid for itself. See [`CONTEXT.md`](CONTEXT.md) for the domain language and [issue #1](https://github.com/jingfee/solarcalc/issues/1) for the spec.

It is being built: so far it has the login, the yearly prices, investments and adjustments on Inställningar, and otherwise empty pages.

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
| `DATA_DIR`                | Directory for the SQLite database (`solarcalc.db`)  |
| `TIMEZONE`                | The owner's IANA time zone, e.g. `Europe/Stockholm` |
| `SOLARCALC_USERNAME`      | The owner's username for logging in                 |
| `SOLARCALC_PASSWORD_HASH` | scrypt hash of the owner's password (see below)     |
| `PORT`                    | Optional: the port to listen on (default 3000)      |

## Login

There is no registration: the one login comes from `SOLARCALC_USERNAME` and `SOLARCALC_PASSWORD_HASH`. Make the hash with `pnpm hash-password` (after `pnpm install`), which asks for the password without echoing it and prints a line like `scrypt:32768:8:1:…` to paste into the environment. Never put the password itself there.

A login lasts 400 days. After 5 failed logins within 15 minutes, further attempts are refused until the oldest is 15 minutes old; restarting the app also clears this. Changing the password does not end existing logins: logging out does.

## Deployment

Solarcalc is meant for the home network or a VPN, **behind HTTPS**: the session cookie is `Secure`, so logging in does not work over plain HTTP from another machine. Do not expose it to the internet.

CI runs the checks on every pull request. Pushes to `main` run them again and then publish a linux/amd64 image to `ghcr.io/jingfee/solarcalc`, tagged `latest` and the commit SHA.

To run it, copy [`deploy/compose.example.yaml`](deploy/compose.example.yaml) to `compose.yaml` and [`deploy/.env.example`](deploy/.env.example) to `.env` next to it, fill in the values, and run `docker compose up -d`. Then point an HTTPS reverse proxy at port 3000. The database is in the volume mounted at `/data`. The image runs as a non-root user and has a health check on `/api/health`. To build it locally: `docker build -t solarcalc .`
