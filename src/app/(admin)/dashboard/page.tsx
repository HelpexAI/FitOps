"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { buttonVariants } from "@/components/ui/Button";
import { Card, KpiCard } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { CardListSkeleton, KpiGridSkeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import {
  apiFetch,
  buildWhatsAppUrl,
  formatPKR,
  formatShortDate,
  formatTimeOnly,
} from "@/lib/client-api";
import {
  type AttendanceLog,
  queryKeys,
  useAnnouncementsQuery,
  useAttendanceFeedQuery,
  useMembersQuery,
} from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

export default function DashboardPage() {
  const { data: session } = useAuthSession({ requireStaff: true });
  const [todayIso, setTodayIso] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setTodayIso(new Date().toISOString().slice(0, 10));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const canViewReports =
    session?.user.role === "OWNER" ||
    Boolean(session?.user.permissions.viewReports);

  const membersQuery = useMembersQuery({ limit: "100" }, Boolean(session));
  const attendanceQuery = useAttendanceFeedQuery(Boolean(session));
  const announcementsQuery = useAnnouncementsQuery(Boolean(session));

  const walkInsQuery = useQuery({
    queryKey: queryKeys.walkInsList({ date: todayIso }),
    queryFn: () =>
      apiFetch<{ summary: { count: number; totalCollected: number } }>(
        `/api/walk-ins?date=${todayIso}`
      ),
    enabled: Boolean(session && todayIso),
  });

  const reportQuery = useQuery({
    queryKey: queryKeys.reportsMonthly({ from: todayIso, to: todayIso }),
    queryFn: () =>
      apiFetch<{ summary: { grossIncome: number } }>(
        `/api/reports/monthly?from=${todayIso}&to=${todayIso}`
      ),
    enabled: Boolean(session && todayIso && canViewReports),
  });

  const members = membersQuery.data?.members ?? [];
  const attendances = attendanceQuery.data?.attendances ?? [];
  const walkInSummary = walkInsQuery.data?.summary ?? {
    count: 0,
    totalCollected: 0,
  };
  const pinnedNotice =
    announcementsQuery.data?.announcements.find((a) => a.isPinned) ?? null;

  const activeMembers = members.filter(
    (m) => m.status === "ACTIVE" || m.status === "EXPIRING_SOON"
  );
  const expiringMembers = members.filter((m) => m.status === "EXPIRING_SOON");
  const duesMembers = members.filter((m) => m.pendingBalance > 0);
  const totalPendingDues = duesMembers.reduce(
    (sum, m) => sum + m.pendingBalance,
    0
  );

  const todayCashIn = canViewReports
    ? (reportQuery.data?.summary.grossIncome ?? walkInSummary.totalCollected)
    : walkInSummary.totalCollected;

  const followUpList = Array.from(
    new Map([...duesMembers, ...expiringMembers].map((m) => [m.id, m])).values()
  ).slice(0, 6);

  const kpiLoading = membersQuery.isLoading || attendanceQuery.isLoading;

  const checkInColumns: DataTableColumn<AttendanceLog>[] = [
    {
      key: "member",
      header: "Member",
      render: (row) => (
        <Link
          href={`/members/${row.member.id}`}
          className="font-semibold text-on-surface hover:text-primary transition-colors"
        >
          {row.member.name}
        </Link>
      ),
    },
    {
      key: "gender",
      header: "Shift",
      render: (row) => (
        <StatusPill variant={row.member.gender === "FEMALE" ? "warning" : "neutral"}>
          {row.member.gender === "FEMALE" ? "Ladies" : "Gents"}
        </StatusPill>
      ),
    },
    {
      key: "source",
      header: "Mode",
      render: (row) => (
        <span className="text-on-surface-variant">
          {row.source === "MEMBER_PORTAL"
            ? "Member App"
            : row.source === "KIOSK"
              ? "Desk"
              : "Manual"}
        </span>
      ),
    },
    {
      key: "time",
      header: "Time",
      align: "right",
      render: (row) => (
        <span className="text-on-surface-variant tabular-nums">
          {formatTimeOnly(row.checkedInAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "right",
      render: (row) => {
        if (row.status === "ALLOWED") {
          return <StatusPill variant="success">Allowed</StatusPill>;
        }
        if (row.status === "DUES_WARNING") {
          return <StatusPill variant="warning">Dues Pending</StatusPill>;
        }
        return (
          <StatusPill variant="error">
            {row.status === "BLOCKED_SHIFT" ? "Blocked Shift" : "Expired"}
          </StatusPill>
        );
      },
    },
  ];

  return (
    <>
      {/* Quick Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <span className="text-[13px] text-on-surface-variant tabular-nums">
          {todayIso ? formatShortDate(todayIso) : "Live Branch Overview"} ·{" "}
          {session?.branch?.name ?? ""}
        </span>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <Link
            href="/expenses"
            className={buttonVariants({ variant: "secondary", size: "md" })}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            <span>Add Expense</span>
          </Link>
          <Link
            href="/walk-ins"
            className={buttonVariants({ variant: "secondary", size: "md" })}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            <span>Walk-In Pass</span>
          </Link>
          <Link
            href="/members/new"
            className={`${buttonVariants({ variant: "primary", size: "md" })} col-span-2 sm:col-span-1`}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            <span>Register Member</span>
          </Link>
        </div>
      </div>

      {/* Pinned Announcement Banner */}
      {pinnedNotice && (
        <div
          role="region"
          aria-label="Pinned announcement"
          className="rounded-lg border border-warning/40 bg-warning-container px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon
              name="campaign"
              className="h-4 w-4 text-on-warning-container shrink-0"
            />
            <p className="text-[13px] text-on-warning-container">
              <strong className="font-semibold">Pinned Notice:</strong>{" "}
              {pinnedNotice.title} — {pinnedNotice.body}
            </p>
          </div>
          <Link
            href="/settings"
            className="text-[12px] font-semibold text-on-warning-container underline hover:opacity-80 shrink-0"
          >
            Manage Notices
          </Link>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      {kpiLoading ? (
        <KpiGridSkeleton count={4} />
      ) : (
        <section
          aria-label="Key branch metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
        >
          <KpiCard
            label="Today's Collection"
            value={formatPKR(todayCashIn)}
            icon={<Icon name="payments" className="h-4 w-4 text-primary" />}
            subtext={`Includes ${formatPKR(walkInSummary.totalCollected)} walk-ins`}
          />

          <KpiCard
            label="Active Members"
            value={activeMembers.length}
            icon={<Icon name="group" className="h-4 w-4 text-primary" />}
            subtext={`${expiringMembers.length} expiring within 3 days`}
          />

          <Card
            padding="kpi"
            className="bg-warning-container border-warning/40 flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-warning-container">
                Pending Dues Total
              </span>
              <Icon
                name="warning"
                className="h-4 w-4 text-on-warning-container shrink-0"
              />
            </div>
            <span className="text-[24px] leading-[30px] font-semibold tracking-tight text-on-warning-container tabular-nums">
              {formatPKR(totalPendingDues)}
            </span>
            <span className="text-[12px] text-on-warning-container tabular-nums">
              ▲ {duesMembers.length} members with partial dues
            </span>
          </Card>

          <KpiCard
            label="Today's Check-Ins"
            value={attendances.length}
            icon={<Icon name="qr" className="h-4 w-4 text-primary" />}
            subtext={`${walkInSummary.count} walk-ins logged today`}
          />
        </section>
      )}

      {/* Main Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-on-surface">
              Recent Check-Ins
            </h2>
            <Link
              href="/attendance"
              className="text-[12px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Open Attendance</span>
              <Icon name="arrowRight" className="h-3.5 w-3.5" />
            </Link>
          </div>

          <DataTable
            columns={checkInColumns}
            rows={attendances.slice(0, 8)}
            rowKey={(r) => r.id}
            loading={attendanceQuery.isLoading}
            emptyMessage="No check-ins recorded yet today."
            mobileRender={(row) => (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/members/${row.member.id}`}
                    className="text-[13px] font-semibold text-on-surface hover:text-primary truncate block"
                  >
                    {row.member.name}
                  </Link>
                  <p className="text-[12px] text-on-surface-variant tabular-nums">
                    {row.member.gender === "FEMALE" ? "Ladies" : "Gents"} ·{" "}
                    {row.source === "MEMBER_PORTAL"
                      ? "Member App"
                      : row.source === "KIOSK"
                        ? "Desk"
                        : "Manual"}{" "}
                    · {formatTimeOnly(row.checkedInAt)}
                  </p>
                </div>
                {row.status === "ALLOWED" ? (
                  <StatusPill variant="success">Allowed</StatusPill>
                ) : row.status === "DUES_WARNING" ? (
                  <StatusPill variant="warning">Dues Pending</StatusPill>
                ) : (
                  <StatusPill variant="error">
                    {row.status === "BLOCKED_SHIFT" ? "Blocked Shift" : "Expired"}
                  </StatusPill>
                )}
              </div>
            )}
          />
        </div>

        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-on-surface">
              Expiring Soon &amp; Dues Follow-Up
            </h2>
            <span className="text-[12px] text-on-surface-variant tabular-nums">
              {followUpList.length} priority
            </span>
          </div>

          {membersQuery.isLoading ? (
            <CardListSkeleton rows={4} />
          ) : (
            <Card padding="none" className="divide-y divide-outline-variant">
              {followUpList.length === 0 ? (
                <p className="p-5 text-[13px] text-on-surface-variant">
                  All active members are paid in full.
                </p>
              ) : (
                followUpList.map((member) => {
                  const msg =
                    member.pendingBalance > 0
                      ? `Assalam-o-Alaikum ${member.name}, gentle reminder from ${session?.tenant?.name ?? "FitOps"} regarding your pending balance of ${formatPKR(member.pendingBalance)}.`
                      : `Assalam-o-Alaikum ${member.name}, your gym membership at ${session?.tenant?.name ?? "FitOps"} is expiring soon (${member.latestSubscription ? formatShortDate(member.latestSubscription.endDate) : ""}).`;
                  return (
                    <div
                      key={member.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/60 transition-colors duration-150"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/members/${member.id}`}
                          className="text-[13px] font-semibold text-on-surface hover:text-primary truncate block"
                        >
                          {member.name}
                        </Link>
                        <p className="text-[12px] text-on-surface-variant tabular-nums truncate">
                          {member.phone} ·{" "}
                          {member.pendingBalance > 0
                            ? `Due ${formatPKR(member.pendingBalance)}`
                            : `Expires ${member.latestSubscription ? formatShortDate(member.latestSubscription.endDate) : "soon"}`}
                        </p>
                      </div>
                      <a
                        href={buildWhatsAppUrl(member.phone, msg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-md border border-success/35 bg-success-container text-on-success-container hover:bg-success hover:text-on-success inline-flex items-center gap-1.5 text-[12px] font-medium transition-all duration-150 active:scale-[0.99] shrink-0"
                      >
                        <Icon name="chat" className="h-3.5 w-3.5" />
                        <span>Remind</span>
                      </a>
                    </div>
                  );
                })
              )}
            </Card>
          )}
        </div>
      </section>
    </>
  );
}
