# Database

## Hosted project

- Project ref: `iqufqtjotgpmhhtvlxwf`
- PostgreSQL: 17.6
- Schema history: all reviewed files in `supabase/migrations/`, through customer reviews and review-policy optimization, were applied during their feature checkpoints
- Not yet applied: `20261021222209_super_admin_role_management.sql`, required by the admin Users & roles page. Its rollback-only check is `tests/database/super-admin-role-management.sql`
- Public application tables use RLS and explicit grants; private payment/return evidence is stored in protected buckets
- Seeded catalogue: 9 bilingual Scrub Vibe products with colour/size variants and inventory

The target model is normalized around products → options → values → variants, with per-variant inventory and append-only movements. Orders snapshot product, variant, price and tax display data to remain historically accurate.

Every public-schema table must explicitly enable RLS. Grants and policies are treated as separate controls. Authorization roles live in server-controlled data/app metadata, never editable user metadata.

## Implemented data model

The foundation migration creates normalized profile/RBAC, catalogue, variant, inventory and append-only movement tables. Later migrations add orders, payment proofs/webhook audits, shipping, carts/wishlists, addresses, discounts, size charts, CMS, recovery automation, commercial merchandising, stock subscriptions/alerts, returns and verified product reviews. Money uses integer minor units and timestamps use `timestamptz`.

Made to order (`20261231239000_made_to_order`): `shop_settings` holds the switch and making days. `order_items.allocated` and `money_sale_items.allocated` are the pieces held from the shelf or made; `orders.pieces_to_make` is kept by a trigger. `returned_pieces` records each lot that came back, its verdict and any problem. All writes go through `security definer` functions that check the role.

Workshop workers (`20270101190000_workshop_workers`): `workshop_workers`, `workshop_jobs`, `workshop_rates` and `workshop_work` are closed to client roles and reached only through `security definer` functions. `workshop_work` stores the price used and a generated amount; rows are voided, not deleted. A payment is a `money_entries` row of kind `worker_payment`, and `private.money_profit` has a `workers` line, so the money book includes pay without copying it. The migration drops and recreates `workshop_made` with a `p_work` argument.

The money book keeps its tables (`money_*`, `product_costs`) closed to direct writes. Admin-only `security definer` functions read and write them, and profit and cash movements are calculated from orders, returns, outside sales and hand-typed entries rather than copied, so correcting a record corrects every total. A trigger moves any cost written to `products` into `product_costs`. `money_sale_items` lists the pieces of an outside sale; `money_sales.stock_state` records whether they are held, gone or back, and every change is written to `inventory_movements` with `reference_type = 'money_sale'`.

Client grants are revoked globally and selectively restored. Public policies expose only publishable catalogue and approved-review data, customer records are owner-scoped, and staff capabilities are role-scoped. Staff checks use a private, locked-down role lookup rather than editable user metadata.

The production storefront reads normalized rows through typed Supabase adapters. Generated database types are maintained in `packages/shared/src/types/database.ts`.

Local migration execution remains unavailable because Docker is not installed on this workstation. Run `pnpm supabase start`, `pnpm supabase db reset`, and `pnpm supabase test db` in an environment with Docker when local PostgreSQL parity is needed.
