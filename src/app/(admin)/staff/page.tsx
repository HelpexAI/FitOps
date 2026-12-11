"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SkeletonBlock } from "@/components/ui/Skeleton";

export default function LegacyStaffRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/employees");
  }, [router]);

  return (
    <div className="p-6">
      <SkeletonBlock className="h-12 w-56 rounded-lg" />
    </div>
  );
}
