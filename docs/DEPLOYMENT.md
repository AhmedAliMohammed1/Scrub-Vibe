# Deployment

Vercel production deployment targets `main`; pull requests receive preview deployments. Production is hosted at `https://scrub-vibe-tau.vercel.app` and linked to Supabase project `iqufqtjotgpmhhtvlxwf`.

## Two Vercel projects

Both projects use this repository. Keep "Include source files outside of the Root Directory" enabled.

| Project | Root Directory | Notes |
| --- | --- | --- |
| Storefront (existing) | `apps/storefront` | Cron jobs are in `apps/storefront/vercel.json` |
| Admin (new) | `apps/admin` | No cron jobs or payment webhooks |

Change the existing project's Root Directory together with the merge to `main`: the repository root no longer contains a Next.js app.

| Variable | Storefront | Admin |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | storefront origin | admin origin |
| `NEXT_PUBLIC_STOREFRONT_URL` | storefront origin | storefront origin |
| `NEXT_PUBLIC_ADMIN_URL` | admin origin (HTTPS) | admin origin |
| `STOREFRONT_REVALIDATION_SECRET` | shared secret | same secret |
| `STOREFRONT_REVALIDATION_URL` | — | storefront origin |
| Supabase URL, publishable key and secret key | yes | yes |
| Resend and staff email settings | yes | yes |
| Payment, OTP, cron and analytics settings | yes | — |

Without `NEXT_PUBLIC_ADMIN_URL`, the storefront's admin links lead to a page that does not exist. Without the revalidation variables, admin edits take up to 60 seconds to appear. Add `https://<admin origin>/en/auth/confirm` and `/ar/auth/confirm` to the redirect URLs in Supabase Auth so staff password resets work.

## Release checks

Configure secrets in Vercel rather than committing them. Use `.env.example` as the environment contract. Server-controlled flag changes require redeployment. Paymob remains disabled until `PAYMOB_ACTIVATION.md` passes; OTP uses `CHECKOUT_PHONE_OTP_ENABLED`; scheduled automation requires `CRON_SECRET`.

Before sign-off, confirm the deployment commit, environment readiness, cron execution, email delivery, Supabase advisors and critical browser journeys.

Production probes are `/api/health/live` and `/api/health/ready`. Configure separate `CRON_SECRET` and `OPERATIONS_SECRET` values; never expose either with `NEXT_PUBLIC_`. Follow `docs/runbooks/RELEASE_ROLLBACK.md` for every production promotion or rollback.
