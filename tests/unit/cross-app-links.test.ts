import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");

function localLinks(directory: string) {
  return readdirSync(join(root, directory), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => /\.tsx$/.test(file))
    .flatMap((file) =>
      Array.from(
        readFileSync(join(root, directory, file), "utf8").matchAll(
          /href=\{\s*`\/\$\{locale\}([^`]*)`/g,
        ),
        (match) => ({ file, path: match[1] }),
      ),
    );
}

// The admin and storefront are deployed on different origins, so links between
// them must go through adminUrl() or storefrontUrl().
describe("links between the separate apps", () => {
  it("keeps relative admin links inside the admin app", () => {
    const links = localLinks("apps/admin/src");
    expect(links.length).toBeGreaterThan(0);
    expect(
      links.filter(({ path }) => !/^\/(admin|account)(?=[/?#$]|$)/.test(path)),
    ).toEqual([]);
  });

  it("never links to /admin relatively from the storefront", () => {
    const links = [
      ...localLinks("apps/storefront/src"),
      ...localLinks("packages/shared/src"),
    ];
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter(({ path }) => path.startsWith("/admin"))).toEqual([]);
  });
});
