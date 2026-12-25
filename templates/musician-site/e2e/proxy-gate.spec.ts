import { expect, test } from "@playwright/test";

/**
 * The proxy gates `/admin` and `/api` on a real server (#507). Next.js 16
 * renamed middleware to proxy, and a proxy file Next doesn't pick up (a
 * wrong name or export in the shell's `src/proxy.ts`) stops gating with
 * no error, which `proxy.test.ts` can't see: it calls the function
 * directly. Every other spec signs in, so this one starts signed out.
 */

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("the proxy, signed out", () => {
  test("sends an admin page to the sign-in page", async ({ request }) => {
    const res = await request.get("/admin/pages", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(new URL(res.headers()["location"], "http://site.test").pathname).toBe("/admin/login");
  });

  test("turns away a gated API call with the handlers' error envelope", async ({ request }) => {
    const res = await request.post("/api/publish-draft", { data: {} });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ ok: false, code: "unauthorized", error: "Sign in to continue." });
  });

  test("lets the sign-in page through", async ({ request }) => {
    const res = await request.get("/admin/login", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
  });
});
