"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Card, KpiCard } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { KpiGridSkeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { buttonVariants } from "@/components/ui/Button";
import { apiFetch, formatPKR, formatShortDate } from "@/lib/client-api";

type AdminGymRow = {
  id: string;
  name: string;
  slug: string;
  ownerName: string;
  email: string;
  phone: string;
  planTier: string;
  onboardingCompleted: boolean;
  isActive: boolean;
  createdAt: string;
  primaryBranch: {
    id: string;
    name: string;
    city: string;
    phone: string;
  } | null;
  counts: {
    branches: number;
    members: number;
    users: number;
    transactions: number;
  };
};

type AdminGymsResponse = {
  summary: {
    totalGyms: number;
    activeGyms: number;
    suspendedGyms: number;
    pendingOnboardingCount: number;
    totalBranches: number;
    totalMembers: number;
    platformGrossVolume: number;
  };
  gyms: AdminGymRow[];
};

export default function SuperAdminDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "gyms", "overview"],
    queryFn: () => apiFetch<AdminGymsResponse>("/api/admin/gyms"),
  });

  const summary = data?.summary;
  const recentGyms = (data?.gyms ?? []).slice(0, 8);

  const columns: DataTableColumn<AdminGymRow>[] = [
    {
      key: "gym",
      header: "Gym",
      render: (row) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-on-surface">
            {row.name}
          </div>
          <div className="truncate text-[12px] text-on-surface-variant">
            {row.primaryBranch
              ? `${row.primaryBranch.name} · ${row.primaryBranch.city}`
              : row.slug}
          </div>
        </div>
      ),
    },
    {
      key: "owner",
      header: "Owner & Contact",
      render: (row) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-on-surface">
            {row.ownerName}
          </div>
          <div className="truncate text-[12px] text-on-surface-variant">
            {row.email}
          </div>
        </div>
      ),
    },
    {
      key: "usage",
      header: "Branches / Members",
      align: "right",
      render: (row) => (
        <span className="tabular-nums text-on-surface-variant">
          {row.counts.branches} / {row.counts.members}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.isActive ? (
            <StatusPill variant="success">Active</StatusPill>
          ) : (
            <StatusPill variant="error">Suspended</StatusPill>
          )}
          {!row.onboardingCompleted ? (
            <StatusPill variant="warning">Pending Setup</StatusPill>
          ) : null}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Joined",
      align: "right",
      render: (row) => (
        <span className="tabular-nums text-on-surface-variant">
          {formatShortDate(row.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-on-surface">
            Platform Overview
          </h1>
          <p className="mt-0.5 text-[13px] text-on-surface-variant">
            Monitor registered gyms, onboarding status, and platform-wide operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/gyms"
            className={buttonVariants({ variant: "secondary", size: "md" })}
          >
            <Icon name="building" className="h-4 w-4" />
            Manage Gyms
          </Link>
          <Link
            href="/admin/settings"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <Icon name="settings" className="h-4 w-4" />
            Platform Settings
          </Link>
        </div>
      </div>

      {isError ? (
        <Card className="border-error/40 bg-error-container">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-on-error-container">
              {error instanceof Error ? error.message : "Failed to load platform metrics."}
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Retry
            </button>
          </div>
        </Card>
      ) : null}

      {isLoading || !summary ? (
        <KpiGridSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total Gyms"
            value={summary.totalGyms}
            subtext={`${summary.totalBranches} total branches`}
            icon={<Icon name="building" className="h-4 w-4" />}
          />
          <KpiCard
            label="Active Gyms"
            value={summary.activeGyms}
            subtext={`${summary.suspendedGyms} suspended · ${summary.pendingOnboardingCount} pending setup`}
            icon={<Icon name="check" className="h-4 w-4" />}
          />
          <KpiCard
            label="Total Members"
            value={summary.totalMembers}
            subtext="Across all tenant branches"
            icon={<Icon name="group" className="h-4 w-4" />}
          />
          <KpiCard
            label="Platform Gross Volume"
            value={formatPKR(summary.platformGrossVolume)}
            subtext="Recorded non-expense ledger entries"
            icon={<Icon name="wallet" className="h-4 w-4" />}
          />
        </div>
      )}

      <Card padding="none">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-on-surface">
              Registered Gyms
            </h2>
            <p className="text-[12px] text-on-surface-variant">
              Latest tenants created on FitOps
            </p>
          </div>
          <Link
            href="/admin/gyms"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            View all gyms
            <Icon name="arrowRight" className="h-3.5 w-3.5" />
          </Link>
        </div>

        <DataTable
          columns={columns}
          rows={recentGyms}
          rowKey={(row) => row.id}
          loading={isLoading}
          emptyMessage="No gyms registered on the platform yet."
          mobileRender={(row) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-on-surface">
                    {row.name}
                  </p>
                  <p className="truncate text-[12px] text-on-surface-variant">
                    {row.ownerName} · {row.email}
                  </p>
                </div>
                {row.isActive ? (
                  <StatusPill variant="success">Active</StatusPill>
                ) : (
                  <StatusPill variant="error">Suspended</StatusPill>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-on-surface-variant">
                <span className="tabular-nums">
                  {row.counts.branches} branch · {row.counts.members} members
                </span>
                <span className="tabular-nums">
                  {formatShortDate(row.createdAt)}
                </span>
              </div>
            </div>
          )}
        />
      </Card>
    </div>
  );
}
