# Yushi Portal

_Ancient Wisdom. Modern Code Review._
_古有御史明察秋毫，今有 AI 守护代码质量_

A web app built with the Next.js App Router, Tailwind CSS 4, and shadcn/ui.

Install dependencies and start the app from the repository root:

```bash
bun install
bun run dev:portal
```

Visit http://localhost:3000.

Use the header selector to switch between English and Simplified Chinese. English
is the default; a `yushi-locale` cookie preserves the selection for one year.
Server rendering reads that cookie to set the initial UI language and HTML `lang`.
Switching languages preserves loaded changes and generated messages. The UI and
error messages are localized; original content and English AI output are unchanged.

Translations live in `src/lib/i18n/zh.ts`, keyed by English source messages.
Use `useLocale().t()` for application copy and keep user-provided content outside
translation calls. Add translations when introducing or changing an error message.

## Common commands

Run these commands from this directory:

```bash
bun run build
bun run start
bun run typecheck
```

Pages are in `src/app`; feature components are in `src/components`. Reusable
shadcn/ui components and theme styles live in `../../packages/ui`, exposed as
`@yushi/ui`. `src/app/globals.css` imports the shared theme and adds diff styles.
The shared library uses Base UI (`base-nova`), including the language menu.

To add another component, run `bunx --no-install shadcn add tooltip` from
`packages/ui`. Portal's `components.json` routes shared UI imports to that package.
Use `@/*` to import modules from `src`.

- `/`: Upload a `.diff` or `.patch`, review changes and original patch messages,
  then generate a new commit message.
- `/pull-request`: Load a public `https://github.com/owner/repo/pull/123` link,
  review its changes, then generate a commit message. Private repositories are
  not supported; no GitHub credentials are used.

Both routes share `src/components/commit-workspace.tsx` and the existing core
commit agent through `generateCommitMessageAction` in `src/app/actions.ts`. Configure `DEEPSEEK_API_KEY` on the
server. Diffs are limited to 100 KB and are sent to AI only when generating.

GitHub requests use the `@yushi/github` workspace library in `packages/github`.
`loadPullRequestAction` keeps Portal's diff validation and returns serializable
success/error results. The library can also be consumed independently by other
workspaces. Client components call both actions in React transitions, without
custom API routes. Next.js enforces the default 1 MB action request limit and
same-origin checks; each action also validates its arguments. Pending actions
cannot be aborted from the browser, so the session ignores obsolete results.

## Rate limiting

When deployed on Vercel, add the Upstash Redis integration from the Vercel
Marketplace and create a database; it injects `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` automatically. With both set, each client IP may
call `generateCommitMessageAction` 10 times per hour and `loadPullRequestAction`
30 times per hour, tracked in `src/lib/rate-limit.ts`. The client IP comes from
server-side request headers. Exceeded clients receive an action error with
`retryAfter` seconds. Without the variables (local development) actions stay
unlimited, and Redis outages fail open so the app keeps working.

## Clerk authentication and Vercel production

Portal hosts its own `/sign-in` and `/sign-up` pages. Both are public, while
`/`, `/pull-request` and the two Server Actions require an authenticated Clerk
session. Successful authentication returns to the requested page (or `/` when
there was no original destination).

### Local and preview deployments

Use the development instance's `pk_test_…` and `sk_test_…` keys in
`apps/portal/.env.local` for local development. In Vercel, use development
keys for Preview/Development and keep `NEXT_PUBLIC_CLERK_PROXY_URL` unset
unless that instance explicitly uses a proxy. Never commit `.env.local`.

### Existing Vercel provider-domain production instance

YuShi's production host is `https://arthur-ming-yushi.vercel.app`. This setup
requires an existing Clerk production instance that supports a provider-domain
proxy (not an ordinary CNAME-based production instance). Check Clerk's Domains
page for the proxy configuration; standard production setups may instead
require a domain you own.

Set these variables in **Vercel → Project → Settings → Environment Variables →
Production** using the keys from the same Clerk production instance:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
NEXT_PUBLIC_CLERK_PROXY_URL=https://arthur-ming-yushi.vercel.app/__clerk
```

The proxy URL must be the same URL configured for the production domain in the
Clerk Dashboard (Domains → Frontend API → Proxy). If the Dashboard requires
verification, deploy the code with the corresponding Vercel variables first,
then verify the proxy. The SDK's `frontendApiProxy` option forwards requests
through `/__clerk` when the explicit proxy variable is present; otherwise the
SDK retains automatic provider-domain detection. Both the middleware and the
`ClerkProvider` now use the app's own sign-in and sign-up paths, rather than an
`accounts.*.vercel.app` host. If you formerly configured external sign-in or
sign-up URL overrides, remove them or change them to the matching `/sign-in`
and `/sign-up` paths. Configure any social OAuth credentials and redirect
allowlists that the production instance requests. Provider-domain setups may
not support every feature of Clerk's hosted Account Portal or email domain.

Redeploy the **Production** environment after changing the variables; the
`NEXT_PUBLIC_*` values are embedded at build time. Do not use live keys in a
preview URL on a different host. Check in a signed-out browser:

- `/` and `/pull-request` redirect to the same host's `/sign-in` page.
- `/sign-in` and `/sign-up` render with no redirect loop.
- `/__clerk/v1/environment` returns Clerk's response, not a Next.js 404.
- Signing in, signing up (if enabled), returning to the original workspace
  route and signing out all work. Existing users should be tested separately
  from new registrations; do not assume development users exist in production.
- The Server Actions reject unauthenticated requests, so the AI key is not
  exposed through a public action.

See [Clerk's Next.js sign-in guide](https://clerk.com/docs/nextjs/guides/development/custom-sign-in-or-up-page),
[Frontend API proxy guide](https://clerk.com/docs/guides/dashboard/dns-domains/proxy-fapi)
and [Vercel deployment guide](https://clerk.com/docs/guides/development/deployment/vercel).
