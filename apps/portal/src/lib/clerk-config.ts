/** Keep the server redirect and client components on the same application routes. */
export const clerkAuthPaths = {
  signInUrl: "/sign-in",
  signUpUrl: "/sign-up",
} as const;

// Preserve Clerk's automatic provider-domain detection when no explicit proxy
// URL is configured. The SDK skips auto-proxy when an explicit URL is set.
export function clerkProxyOptions(proxyUrl?: string) {
  if (!proxyUrl?.trim()) return {};
  return { frontendApiProxy: { enabled: true, path: "/__clerk" } };
}
