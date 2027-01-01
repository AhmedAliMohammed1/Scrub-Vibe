# Architectural decisions

## ADR-001 — Supabase PostgreSQL as system of record

**Status:** Accepted. **Reason:** Commerce data is relational and needs transactions, constraints, auditability and row-level authorization.

## ADR-002 — Repository boundary with explicit development adapter

**Status:** Accepted. **Reason:** Pages can run without credentials while production remains database-first. The demo adapter is labelled and cannot be mistaken for the production store.

## ADR-003 — Locale-prefixed App Router

**Status:** Accepted. **Reason:** `/en` and `/ar` provide indexable, shareable locale URLs and deterministic `dir` switching. A message framework can replace the compact dictionary when translation volume grows.

## ADR-004 — Money in integer minor units

**Status:** Accepted. **Reason:** Avoids floating-point pricing defects and maps cleanly to payment providers.

## ADR-005 — Provider abstractions for payments, shipping and email

**Status:** Accepted. **Reason:** Paymob/COD, Egyptian couriers and Resend must be replaceable and testable without leaking provider concerns into checkout.

## ADR-006 — Original editorial identity

**Status:** Accepted. **Reason:** The reference informs structure only. NOVA Cairo uses original copy, generated photography and a sand/clay/olive visual system.

## ADR-007 — Database-backed RBAC with private policy helper

**Status:** Accepted. **Reason:** Roles are server-controlled relational data. A private `security definer` helper performs indexed role lookup for RLS, explicitly checks `auth.uid()`, fixes its search path and revokes broad execution.

## ADR-008 — Supabase session refresh in Next.js 16 Proxy

**Status:** Accepted. **Reason:** Server Components cannot write refreshed cookies. Proxy verifies claims before rendering and propagates the cache-prevention headers supplied by the current SSR client.

## ADR-009 — Explicit Paymob activation and callback source of truth

**Status:** Accepted. **Reason:** Paymob stays unavailable unless `PAYMOB_ENABLED=true` and every credential/callback setting is valid. Server-to-server HMAC callbacks—not browser redirects—are authoritative. Callback identities are deduplicated in PostgreSQL, successful payments cannot be downgraded by later failures, and only payload digests plus operational identifiers are retained for audit.

## ADR-010 — Server-authoritative shipping quotes with immutable order snapshots

**Status:** Accepted. **Reason:** The checkout UI may preview delivery charges, but the order transaction validates the selected Egyptian governorate/city and recalculates the zone fee, free-shipping discount and COD surcharge from live database settings. Each order stores the resulting zone, destination labels, charge breakdown and delivery window so later admin rate changes cannot rewrite the commercial terms promised to the customer.

## ADR-011 — Multi-stage transactional order lifecycle notifications

**Status:** Accepted. **Reason:** Customers receive real-time, non-blocking bilingual (Arabic/English) email notifications throughout their entire order lifecycle (Order Placed, Payment Approved, In Preparation, Shipped with Tracking, Out for Delivery, Delivered, and Cancelled), as well as on any staff update note. Sending failures never abort administrative or customer transactions, and sandbox/unverified sender domains safely fall back to Resend's onboarding domain to avoid delivery disruptions.

## ADR-012 — Size charts hold garment measurements; recommendation runs on the client

**Status:** Accepted, revised for the redesigned size guide. **Reason:** The shop publishes measurements of the garment itself, so `size_chart_entries` stores those (shoulder, chest, waist, hips, thigh, sleeve, lengths) plus a weight range per size, and the browser adds the needed room (at least 3 cm at chest and hips, 2 cm at waist and thigh). General charts exist for women and men; a product can have its own, and unisex products let the shopper choose. XS and 3XL are interpolated from the published sizes and marked as estimates, as are men's weight ranges. What the shopper types stays in their browser.

## ADR-013 — Server-authoritative promotions with immutable redemption snapshots

**Status:** Accepted. **Reason:** Discount eligibility and amounts must never trust browser totals. PostgreSQL locks and revalidates the code, campaign, live variant prices, schedules, usage limits, customer limits and budgets in the same transaction that reserves inventory and creates the order. Orders and redemptions retain code/campaign names and monetary snapshots so later campaign edits cannot rewrite historical commercial terms. Promotion RPCs are executable only by the server service role, while RLS limits campaign management and reporting to authorized staff.

## ADR-014 — Customer Saved Addresses & Checkout Prefill Architecture

**Status:** Accepted. **Reason:** Healthcare professionals frequently purchase scrubs for delivery to specialized clinical locations (hospitals, clinics, surgery centers) or home. Customer delivery addresses are stored in `customer_addresses` with owner-scoped RLS and foreign-key constraints to Egyptian `shipping_governorates`. A PostgreSQL trigger transparently enforces single-default logic on insert, update, and delete. At checkout, registered customers can 1-click apply saved addresses—which instantly updates delivery zones, shipping rates, and COD rules without manual re-entry—or choose to save new delivery destinations directly from the checkout form.

## ADR-015 — Storefront Merchandising CMS & Dynamic Banners Architecture

**Status:** Accepted. **Reason:** Store administrators need the capability to publish, schedule, reorder, and style promotional messaging (announcement tickers, full-bleed hero carousels, and editorial promo blocks) without code redeployments or developer intervention. Data is stored in `cms_banners` with bilingual fields (`en`/`ar`), schedule windows (`starts_at`, `ends_at`), background and text colors, and media paths hosted in a dedicated public Supabase Storage bucket (`banners`). Public read RLS strictly filters by active status and current schedule timestamp, while writes are restricted to administrative roles (`admin`, `super_admin`). On the storefront, components implement graceful fallback: when no active CMS banners exist, the hardcoded foundational brand copy and assets render seamlessly with zero visual regression.

## ADR-016 — Automated Abandoned-Cart Recovery Sequence Architecture

**Status:** Accepted. **Reason:** To recover lost sales while respecting customer privacy and anti-spam standards, cart recovery operates on server-persisted carts belonging to authenticated or identified customers. An index-backed PostgreSQL RPC (`find_abandoned_cart_candidates`) identifies unpurchased carts meeting strict delay windows (2h, 24h, 48h) and progression requirements without client-side polling or race conditions. A Vercel Cron route (`/api/cron/abandoned-cart`) orchestrates a 3-stage escalation: gentle reminder, urgency notification, and an auto-generated limited-time single-use discount code (`RECOVER-XXXX`). Emails feature bilingual HTML responsive layouts, direct cart restore and checkout auto-apply links, and cryptographic HMAC-signed 1-click unsubscribe links storing opt-outs in `profiles.cart_recovery_opt_out`. Successful order completions asynchronously mark notifications as recovered, feeding live recovery rates and attributed revenue directly into the operations dashboard.

## ADR-017 — Separate Storefront and Admin Applications

**Status:** Accepted. **Reason:** Staff tools and the customer store have different audiences, risk and release needs. They are now two Next.js apps in one pnpm workspace that share `packages/shared`, so staff routes and mutations are not shipped with the storefront. `scripts/verify-workspace.mjs` runs after every full build and fails if staff routes or actions appear in the storefront, or if cron jobs or payment webhooks appear in the admin. Both apps use the same Supabase project, and database policies remain the final authorization check.

## ADR-018 — Best Sellers on the Home Page

**Status:** Accepted. **Reason:** Visitors should see what sells first, but sales figures are private and the storefront reads as an anonymous visitor. A `security definer` function, `best_seller_ranks`, adds up pieces sold (website orders from confirmation onwards less completed returns, plus money-book sales not cancelled or returned) and returns only each product's place, never a quantity. If it cannot be read, the page keeps its newest-first order.

## ADR-019 — Buy Now Is Separate From the Bag

**Status:** Accepted. **Reason:** A shopper who presses “Buy now” is asking to pay for that piece, not for whatever was left in the bag earlier, and should not lose the bag either. The choice is kept apart from the bag in the browser tab, the checkout marks the order `buyNow` so the bag is neither emptied nor counted as a recovered cart, and the shopper can move the piece into the bag and pay for everything from the checkout. If the choice is gone, `/checkout?buy=now` says so instead of falling back to the bag.

## ADR-020 — Sleeve Length Is Part of the Variant

**Status:** Accepted. **Reason:** Half and full sleeve are different garments to cut, stock, return and count, so each colour and size has one variant per length instead of a note on the order line. The price is the same for both. A product with one length or none keeps a single variant per colour and size. When an existing product first gets both lengths, its current pieces become half sleeve, so their stock, SKU and order history stay; the full-sleeve pieces get SKUs ending in `-LONG`. Removing a length switches its variants off rather than deleting them.
