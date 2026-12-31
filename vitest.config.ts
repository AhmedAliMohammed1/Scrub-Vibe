import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";

const shared = resolve(__dirname, "packages/shared/src");
const storefront = resolve(__dirname, "apps/storefront/src");
const admin = resolve(__dirname, "apps/admin/src");
const extensions = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

/**
 * Mirrors each app's tsconfig: `@/x` resolves inside the importing app first,
 * then in packages/shared. Tests and shared code look in shared first.
 */
function workspaceAlias(): Plugin {
  return {
    name: "scrub-vibe-workspace-alias",
    enforce: "pre",
    resolveId(source, importer) {
      if (!source.startsWith("@/")) return null;
      const from = importer?.replaceAll("\\", "/") ?? "";
      const roots = from.includes("/apps/admin/src/")
        ? [admin, shared]
        : from.includes("/apps/storefront/src/")
          ? [storefront, shared]
          : [shared, storefront, admin];
      for (const root of roots) {
        for (const extension of extensions) {
          const file = resolve(root, `${source.slice(2)}${extension}`);
          if (existsSync(file) && statSync(file).isFile())
            return file.replaceAll("\\", "/");
        }
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [workspaceAlias()],
  resolve: {
    alias: {
      "server-only": resolve(__dirname, "./tests/mocks/empty.ts"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
