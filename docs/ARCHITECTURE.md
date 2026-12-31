# Architecture

Next.js App Router serves localized React Server Component pages. Reads go through domain repositories; trusted UI mutations will use Server Actions, while webhooks and external APIs use Route Handlers. Supabase PostgreSQL is the source of truth and all exposed tables require RLS plus least-privilege grants.

The present `DevelopmentCatalog` is an explicit no-credentials adapter. It preserves the production interface but is not a production data store.

Catalogue discovery is request-driven: the shop page parses a strict allow-list of URL search parameters, loads the RLS-filtered catalogue through the active repository, then applies a pure localized filter/sort pipeline. This keeps URLs shareable and the filter contract independently testable; database-side search can replace the pipeline when catalogue scale requires pagination without changing the page interface.

## Boundaries

- `apps/storefront/src/app` — customer routes, APIs, webhooks and cron jobs
- `apps/admin/src` — staff routes, staff-only features and mutations
- `packages/shared/src/components` — presentation and interactive UI
- `packages/shared/src/features` — domain types and feature code
- `packages/shared/src/lib` — repositories, localization and shared policies
- `supabase/migrations` — reviewed schema history
- `tests` — unit, integration and later E2E suites

`@/*` resolves inside the importing app first, then in `packages/shared/src`. Links from one app to the other must use `storefrontUrl()` or `adminUrl()` because the apps are on different origins.

Public catalogue reads are cached for 60 seconds. Admin mutations also call the storefront's `POST /api/revalidate` with a bearer secret, so edits appear immediately. Checkout and inventory never use this cache.

`Product.category` is the audience (women, men or unisex) used by filters, size charts and the Merchant feed. Categories managed in the admin are exposed separately as `Product.collection`.
