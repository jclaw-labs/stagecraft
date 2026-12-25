import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { minimalAppFiles } from "./check-musician-site-package.mjs";

describe("minimalAppFiles", () => {
  const files = minimalAppFiles({ templateTarball: "/p/t.tgz", upgradersTarball: "/p/u.tgz" });

  it("installs both tarballs next to the Next.js peers", () => {
    const pkg = JSON.parse(files["package.json"]);
    expect(pkg.dependencies).toMatchObject({
      "@jclaw-labs/musician-site": "file:/p/t.tgz",
      "@jclaw-labs/content-upgraders": "file:/p/u.tgz",
      next: "^15.5.31",
    });
  });

  it("takes the package's root layout and the admin router", () => {
    expect(files["app/layout.tsx"]).toContain('from "@jclaw-labs/musician-site/app/layout"');
    expect(files["app/admin/[[...path]]/page.tsx"]).toContain('from "@jclaw-labs/musician-site/admin/router"');
    expect(files["app/admin/[[...path]]/page.tsx"]).toContain('export const dynamic = "force-dynamic";');
  });

  it("imports only subpaths the package's exports map serves", () => {
    const pkg = JSON.parse(
      fs.readFileSync(new URL("../templates/musician-site/package.json", import.meta.url), "utf8"),
    );
    const specifiers = Object.values(files).flatMap((content) =>
      [...content.matchAll(/from "@jclaw-labs\/musician-site\/([^"]+)"/g)].map(([, subpath]) => `./${subpath}`),
    );
    expect(specifiers.length).toBeGreaterThan(0);
    for (const specifier of specifiers) expect(Object.keys(pkg.exports)).toContain(specifier);
  });

  it("reaches client components and the #components, #lib and #puck imports through the admin router", () => {
    const src = (file) => fs.readFileSync(new URL(`../templates/musician-site/src/${file}`, import.meta.url), "utf8");
    const editor = src("admin/pages/[slug]/Editor.tsx");
    expect(src("admin/router.tsx")).toMatch(/from "#lib\/[^"]+\.js"/);
    expect(editor).toMatch(/^"use client";/);
    expect(editor).toMatch(/from "#components\/[^"]+\.js"/);
    expect(editor).toMatch(/from "#puck\/[^"]+\.js"/);
  });
});
