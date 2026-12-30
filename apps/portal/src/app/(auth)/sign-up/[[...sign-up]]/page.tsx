import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { clerkAuthPaths } from "@/lib/clerk-config";

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUp
        routing="path"
        path={clerkAuthPaths.signUpUrl}
        signInUrl={clerkAuthPaths.signInUrl}
        fallbackRedirectUrl="/"
      />
    </Suspense>
  );
}
