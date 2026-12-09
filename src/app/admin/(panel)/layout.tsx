"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  SuperAdminShell,
  type SuperAdminInfo,
} from "@/components/SuperAdminShell";
import { AppShellSkeleton } from "@/components/ui/Skeleton";
import { ApiError, apiFetch } from "@/lib/client-api";

export default function SuperAdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  const meQuery = useQuery<{ admin: SuperAdminInfo }, ApiError>({
    queryKey: ["admin", "me"],
    queryFn: () => apiFetch<{ admin: SuperAdminInfo }>("/api/admin/auth/me"),
    retry: false,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (meQuery.error && meQuery.error.status === 401) {
      router.replace("/admin");
    }
  }, [meQuery.error, router]);

  if (meQuery.isLoading || !meQuery.data?.admin) {
    return (
      <>
        <AppShellSkeleton />
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </>
    );
  }

  return <SuperAdminShell admin={meQuery.data.admin}>{children}</SuperAdminShell>;
}
