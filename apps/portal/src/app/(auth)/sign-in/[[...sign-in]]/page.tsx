import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { clerkAuthPaths } from "@/lib/clerk-config";

export default function SignInPage() {
  return (
    <Suspense>
      <SignIn
        routing="path"
        path={clerkAuthPaths.signInUrl}
        signUpUrl={clerkAuthPaths.signUpUrl}
        fallbackRedirectUrl="/"
      />
    </Suspense>
  );
}
