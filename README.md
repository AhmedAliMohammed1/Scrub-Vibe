# Scrub Vibe Commerce

Bilingual, production-oriented medical apparel commerce platform for Scrub Vibe Egypt. It combines a responsive English/Arabic storefront with Supabase catalogue, inventory, authentication, checkout, orders, returns, reviews, marketing automation and role-scoped administration.

## Quick start

```bash
pnpm install
cp .env.example apps/storefront/.env.local
cp .env.example apps/admin/.env.local
pnpm dev         # storefront on http://localhost:3000
pnpm dev:admin   # admin on http://localhost:3001
```

The repository is a pnpm workspace with two separately deployed Next.js apps:

- `apps/storefront` — customer store, checkout, payment webhooks and cron jobs
- `apps/admin` — staff dashboard with its own sign-in
- `packages/shared` — components, features, database access and styles used by both

Each app reads the env file in its own folder. In `apps/admin/.env.local` set `NEXT_PUBLIC_APP_URL=http://localhost:3001`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the variables that connect the two apps.

Without Supabase credentials the public UI can use the typed development catalogue adapter; authentication and protected commerce operations require the configured hosted project. Never expose the Supabase secret/service-role key to the browser.

## Commands

- `pnpm lint` — ESLint with Next.js Core Web Vitals rules
- `pnpm typecheck` — strict TypeScript verification
- `pnpm test` — unit and integration tests
- `pnpm test:integration` — migration and security integration tests
- `pnpm build` — production build of both apps, then a check that staff code stays out of the storefront
- `pnpm build:storefront` / `pnpm build:admin` — build one app

See [PROJECT_STATE.md](PROJECT_STATE.md) for the current feature/remaining-work inventory, [TASKS.md](TASKS.md) for delivery history and [PAYMOB_ACTIVATION.md](PAYMOB_ACTIVATION.md) before enabling Paymob.
