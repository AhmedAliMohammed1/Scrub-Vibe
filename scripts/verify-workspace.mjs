// Run after `pnpm build`: confirms the storefront and admin stay separate.
import assert from "node:assert/strict";
import fs from "node:fs";

const manifest = (app, name) =>
  fs.readFileSync(`apps/${app}/.next/server/${name}`, "utf8");
const routes = (app) =>
  Object.keys(JSON.parse(manifest(app, "app-paths-manifest.json")));

const storefront = routes("storefront");
const admin = routes("admin");

assert.ok(
  !storefront.some((route) => route.includes("/admin")),
  "Storefront must not include admin routes",
);
assert.ok(
  admin.some((route) => route.includes("/admin/orders")),
  "Admin must include the staff routes",
);
assert.ok(
  !admin.some(
    (route) => route.includes("/api/cron") || route.includes("/api/payments/"),
  ),
  "Cron jobs and payment webhooks belong to the storefront only",
);

const storefrontActions = manifest(
  "storefront",
  "server-reference-manifest.json",
);
for (const name of [
  "createProductAction",
  "updateProductAction",
  "deleteProductAction",
  "moderateReviewAction",
  "createBannerAction",
  "createCategoryAction",
  "updateCategoryAction",
  "deleteCategoryAction",
  "changeUserRoleAction",
])
  assert.ok(
    !storefrontActions.includes(`"${name}"`),
    `${name} leaked into the storefront`,
  );

console.log("Storefront and admin routes, actions and jobs are separate.");
