"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SkeletonBlock } from "@/components/ui/Skeleton";

export default function LegacyKioskRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/attendance");
  }, [router]);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-6">
      <SkeletonBlock className="h-12 w-56 rounded-lg" />
    </main>
  );
}
