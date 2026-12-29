import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { clerkAuthPaths, clerkProxyOptions } from "@/lib/clerk-config";

const isProtectedRoute = createRouteMatcher(["/", "/pull-request(.*)"]);

export default clerkMiddleware(
  async (auth, req) => {
    if (isProtectedRoute(req)) {
      await auth.protect();
    }
  },
  {
    ...clerkAuthPaths,
    ...clerkProxyOptions(process.env.NEXT_PUBLIC_CLERK_PROXY_URL),
  },
);

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for Clerk's auto-proxy path
    "/__clerk/:path*",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
