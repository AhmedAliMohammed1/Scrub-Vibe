# Project state

- **Current phase:** Production hardening and external-provider activation
- **Current branch:** `main`
- **Hosted application:** `https://scrub-vibe-tau.vercel.app`
- **Supabase project:** `iqufqtjotgpmhhtvlxwf`
- **Latest feature:** Production operations foundation: health/readiness, structured runtime errors, fail-closed cron security, operational escalation, verified backup/restore drills, release/rollback and incident runbooks, and automated smoke/security workflows
- **Known application bugs:** None confirmed in the implemented scope

## Implemented

- WhatsApp button on each admin order: a chat with the order's number and an Arabic confirmation message already typed (`apps/admin/src/features/orders/whatsapp.ts`). Staff send it themselves. Its picture links are the storefront's `/p/<picture id>`, which serves pictures of published products only.
- Home page “Shop by category” photos: staff upload one per box on the admin Shop page; they live in the `banners` storage bucket under `categories/` (no table), a box without one shows a product picture, and staff can drag a photo to choose the part that shows (kept in the file name).
- Workshop workers (migration `20270101190000_workshop_workers.sql`, **not yet applied to the hosted database**; apply it before publishing the app code): who worked on each order, piece prices, worker accounts and payments, pay taken off profit, per-order calculation and Excel export. See `docs/ADMIN.md`.
- “Buy now” on product pages, the phone buy bar and sets: checkout for that choice alone (`/checkout?buy=now`), leaving the bag unchanged.
- Sleeve length (half/full): a third variant option beside colour and size, chosen by staff per product and by the shopper; `order_items.sleeve` keeps it on the order.
- Home page ordered by pieces sold (migration `20270101120000_best_sellers.sql`): website orders from confirmation onwards less completed returns, plus money-book sales not cancelled or returned.
- Separate storefront and admin apps in one pnpm workspace, with shared code in `packages/shared` (ported from the KOVA codebase; not yet deployed as two projects).
- Admin category management and super-admin role management.
- Admin money book (`/admin/money`, admins only): net profit on orders the customer has received, every cash movement across cash, Vodafone Cash, InstaPay/bank and courier balances, sales made outside the website, expenses, partner shares and Excel exports. Product cost is kept in a staff-only table (migration `20261231235000_money_book.sql`). Sales made outside the website take the colours and sizes sold from the shop's stock (migration `20261231236000_money_sale_stock.sql`).
- Return losses (migration `20270102120000_return_losses.sql`): every returned order records its delivery out, delivery back and other items staff choose (200 EGP of advertising by default, shown in the return's loss only), on `/admin/money/returns`.
- Money calculation fixes (migration `20270102130000_money_fixes.sql`): courier estimate uses the area's delivery price when delivery was free, a piece with no cost no longer hides the others, typed order costs are kept apart from product costs, refunds cannot be recorded twice, approving a receipt after shipping keeps the order status, and all product costs are typed on one screen.
- Order status and returns (migration `20270102140000_order_returns.sql`): progress steps on every order; one form for the returned pieces and the refund; free status and payment lists replaced by single-purpose buttons.
- Made to order (migration `20261231239000_made_to_order.sql`): orders are accepted without stock and made afterwards; `/admin/workshop` records making, checks returned pieces and puts good ones back in stock. See `docs/ADMIN.md`.
- Storefront order lookup, help pages, selectable colour swatches on product cards, 60-second public caching with on-demand refresh, and language switching that keeps the current page and filters.
- Responsive bilingual English/Arabic storefront with LTR/RTL layouts, accessible navigation, catalogue search/filter/sort, SEO metadata and mobile-first product discovery.
- Normalized Supabase catalogue with localized products, multi-colour and multi-size variants, colour-specific multi-image galleries, live inventory and safe admin creation/editing/deletion.
- Supabase Auth with PKCE sessions, registration, sign-in/out, password recovery, server-validated RBAC and owner-scoped account data.
- Persistent authenticated cart and wishlist with guest merge, optimistic updates, quantity controls and idempotent synchronization.
- Egypt-only transactional checkout with validated customer names and mobile numbers, simple/detailed addresses, saved-address prefill, shipping zones, promotions, stock reservation and actionable bilingual errors.
- Cash on delivery with no deposit: admins switch it on in `/admin/shipping` (`save_cod_without_deposit`, admin and super admin). While on, an order made only of 0-deposit products needs no transfer or receipt; it waits in `payment_review` with `cod_due` (shown as waiting for confirmation), never expires, and staff confirm it. Off by default.
- COD with per-product deposits, Vodafone Cash and InstaPay private proof verification, replacement proof upload, and a complete but intentionally dormant Paymob integration.
- Customer order history, guest/account tracking, invoices, shipment details, fulfilment timeline and bilingual lifecycle email notifications.
- Customer returns/exchanges with evidence, item quantities, status history and customer-facing notes; role-scoped admin approval, receiving, restocking and refund/store-credit/exchange settlement.
- Verified-purchase product reviews with star ratings, fit and recommendation feedback, customer edit/delete, admin moderation/responses/featured reviews, aggregates and structured SEO data.
- Size finder (height/weight or body measurements) over database-backed women's, men's and per-product garment charts, with staff editing in `/admin/sizes`.
- Admin-managed campaigns and discount codes with schedules, eligibility, caps, usage limits, budgets, atomic redemption and reporting. Admins can delete a code; past orders keep their discount and the redemption still counts towards its campaign.
- Storefront CMS for announcements, hero carousels and promotional sections with Supabase Storage media.
- Product bundles, cross-sell/complete-the-look recommendations, low-stock alerts, back-in-stock subscriptions and notification automation.
- First-party commerce analytics, admin dashboards, CSV exports, Google Merchant feed, optional GA4/Meta scripts and Meta Conversions API integration.
- Pay-in-full discount: admins set a percentage of the products, switch it on or off and give it optional Cairo start and end times (`/admin/discounts`). Checkout offers it to full online payments instead of a cash-on-delivery deposit, and `create_promotional_order` has the final say. It adds to a discount code, and `orders.pay_full_discount_minor` records its share of `discount_minor`.
- Three-stage abandoned-cart recovery with signed unsubscribe, recovery discounts, conversion attribution and Vercel Cron scheduling.
- Pagination for long customer and admin collections, responsive admin tools and role-aware navigation.
- Task-first admin: a home list of what is waiting, a short menu with a phone bottom bar, one next-step button per order, one-save stock counts per product, and less-used settings folded away.
- Editing a product keeps each colour and size's stock: variants are matched by colour and size, not by code (migration `20261231230000_keep_stock_on_product_edit.sql`).
- RLS, least-privilege grants, private storage, server-authoritative commerce operations, idempotent callbacks and security regression coverage.
- Production operations with liveness/readiness endpoints, structured server-error logs, fail-closed cron authentication, expired-reservation cleanup, stale proof/payment/webhook escalation, database and Storage backup integrity tooling, non-production restore drills, hourly smoke monitoring, weekly dependency/CodeQL scanning and complete operator runbooks.

## Remaining or externally blocked

1. Activate and acceptance-test Paymob with merchant sandbox/live credentials and registered webhook.
2. Configure and validate production Twilio Verify credentials if checkout phone OTP is enabled.
3. Implement automated WhatsApp Business notifications; current WhatsApp usage is link-based only.
4. Verify a Scrub Vibe sender domain in Resend and set `RESEND_FROM_EMAIL`.
5. Configure GA4, Meta Pixel and Meta CAPI credentials and validate event deduplication in production.
6. Configure `CRON_SECRET` and `OPERATIONS_SECRET` in Vercel and confirm the deployed health/cron workflows.
7. Optionally add longer-retention external observability and distributed rate limiting (Vercel-native structured logging and smoke monitoring are implemented; Sentry and Upstash remain optional extensions).
8. Add committed Playwright end-to-end journeys for authentication, checkout, proof review, returns, reviews and admin operations.
9. Run the first encrypted backup and non-production restore drill, then record the measured RPO/RTO.
10. Upgrade Supabase to Pro if leaked-password protection is required; the setting is unavailable on the current Free plan. Re-review the remaining intentional/optimization advisor findings before launch sign-off.

## External configuration required

- Supabase URL, publishable key and server secret.
- Vodafone Cash destination and InstaPay address.
- Resend API key, verified sender and staff destination.
- `CRON_SECRET` for scheduled automation.
- Twilio Verify credentials only when OTP is enabled.
- Paymob keys/HMAC/integration IDs only when Paymob is activated.
- Optional GA4 and Meta credentials for external marketing attribution.

## Verification baseline

- Production operations checkpoint: **34 test files / 332 tests passed**; ESLint, strict TypeScript and the Next.js 16.3.3 production build passed.
- Live migration verification confirmed three operational indexes, eleven optimized owner policies and revoked direct access to trigger-only functions.
- Responsive English, Arabic/RTL and 390px product/review/admin flows remain covered by the previous browser QA checkpoint.
- Supabase leaked-password protection remains unavailable on the current Free plan; other remaining advisor entries are intentional access patterns or future optimization work.
- Full historical verification evidence is recorded in `TEST_REPORT.md`.

## Next action

Choose the next production-hardening or customer-growth feature after reviewing the remaining list above.

## Resume protocol

Read this file, `TASKS.md`, `IMPLEMENTATION_PLAN.md`, `DECISIONS.md`, `TEST_REPORT.md`, then inspect `git status` and `git log` before changing code.
