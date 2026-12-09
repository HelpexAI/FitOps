"use client";

import React from "react";
import { AppShell } from "@/components/AppShell";
import { AppShellSkeleton } from "@/components/ui/Skeleton";
import { useAuthSession } from "@/lib/useAuthSession";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, loading } = useAuthSession({ requireStaff: true });

  if (
    loading ||
    !session ||
    (session.user.role !== "MEMBER" &&
      session.tenant &&
      session.tenant.onboardingCompleted === false)
  ) {
    return (
      <>
        <AppShellSkeleton />
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </>
    );
  }

  return <AppShell session={session}>{children}</AppShell>;
}
