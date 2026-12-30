import Image from "next/image";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-8">
      <div className="flex items-center gap-3">
        <Image
          src="/brand/yushi-mark.svg"
          width={40}
          height={40}
          alt=""
          unoptimized
        />
        <span className="font-[Georgia,'Times_New_Roman',serif] text-3xl tracking-tight">
          Yushi
        </span>
      </div>
      {children}
    </main>
  );
}
