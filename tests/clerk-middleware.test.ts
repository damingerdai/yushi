import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

// Run the real Clerk SDK in an isolated process: server-action tests mock it.
// Fake production keys and a stubbed fetch guarantee no Clerk API calls.
test("production middleware redirects locally and forwards the Frontend API proxy", () => {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "-e",
      `
      import assert from "node:assert/strict";
      let forwarded = 0;
      globalThis.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        assert.equal(url, "https://frontend-api.clerk.dev/v1/environment");
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        assert.equal(headers.get("clerk-proxy-url"), "https://example.vercel.app/__clerk");
        assert.equal(headers.get("clerk-secret-key"), process.env.CLERK_SECRET_KEY);
        forwarded++;
        return Response.json({ ok: true });
      };
      const { NextRequest } = await import("next/server");
      const { default: proxy } = await import("./src/proxy");
      const event = { waitUntil() {} };
      const request = (path) => new NextRequest("https://example.vercel.app" + path, {
        headers: { accept: "text/html", "x-forwarded-for": "192.0.2.10" },
      });
      for (const path of ["/", "/pull-request"]) {
        const response = await proxy(request(path), event);
        assert.equal(response.status, 307);
        const location = new URL(response.headers.get("location"), "https://example.vercel.app");
        assert.equal(location.origin, "https://example.vercel.app");
        assert.equal(location.pathname, "/sign-in");
        assert.equal(location.searchParams.get("redirect_url"), "https://example.vercel.app" + path);
      }
      for (const path of ["/sign-in", "/sign-up", "/sign-in/sso-callback"]) {
        const response = await proxy(request(path), event);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("location"), null);
      }
      const response = await proxy(request("/__clerk/v1/environment"), event);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true });
      assert.equal(forwarded, 1);
    `,
    ],
    cwd: fileURLToPath(new URL("../apps/portal/", import.meta.url)),
    env: {
      ...process.env,
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from("clerk.example.test$").toString("base64")}`,
      // Generate a throwaway fixture at runtime; never commit a key-shaped literal.
      CLERK_SECRET_KEY: [
        "sk",
        "live",
        crypto.randomUUID().replaceAll("-", ""),
      ].join("_"),
      NEXT_PUBLIC_CLERK_PROXY_URL: "https://example.vercel.app/__clerk",
      CLERK_TELEMETRY_DISABLED: "1",
      CLERK_PROXY_URL: "",
    },
  });
  expect(result.stderr.toString()).not.toContain("AssertionError");
  expect(result.exitCode).toBe(0);
});
