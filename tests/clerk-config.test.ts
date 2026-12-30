import { expect, test } from "bun:test";
import {
  clerkAuthPaths,
  clerkProxyOptions,
} from "../apps/portal/src/lib/clerk-config";

test("auth redirects and pages share the first-party paths", () => {
  expect(clerkAuthPaths).toEqual({
    signInUrl: "/sign-in",
    signUpUrl: "/sign-up",
  });
});

test("explicit proxy URL enables SDK forwarding; omitted URL preserves auto detection", () => {
  expect(clerkProxyOptions()).toEqual({});
  expect(clerkProxyOptions(" ")).toEqual({});
  expect(clerkProxyOptions("https://example.vercel.app/__clerk")).toEqual({
    frontendApiProxy: { enabled: true, path: "/__clerk" },
  });
});
