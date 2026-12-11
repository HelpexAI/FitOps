"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { CardListSkeleton, SkeletonBlock, Spinner } from "@/components/ui/Skeleton";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  ApiError,
  apiFetch,
  formatDateTime,
  formatMemberDigits,
  formatPaymentMethod,
  formatPKR,
  formatShortDate,
  getInitials,
} from "@/lib/client-api";
import {
  useAnnouncementsQuery,
  useAttendanceFeedQuery,
  useInvalidateFitOpsCache,
  useLogoutMutation,
} from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

type PortalTab = "home" | "attendance" | "payments" | "profile";

export default function MemberPortalPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, loading: sessionLoading, refresh } = useAuthSession({
    requireMember: true,
  });
  const cache = useInvalidateFitOpsCache();
  const logoutMutation = useLogoutMutation();

  const switchMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiFetch<{ redirectTo: string }>("/api/auth/switch-workspace", {
        method: "POST",
        body: JSON.stringify({ membershipId }),
      }),
    onSuccess: (res) => {
      queryClient.clear();
      if (res.redirectTo !== "/portal") {
        router.replace(res.redirectTo);
      } else {
        void refresh();
      }
    },
  });

  const attendanceQuery = useAttendanceFeedQuery(Boolean(session));
  const announcementsQuery = useAnnouncementsQuery(Boolean(session));

  const [nowMs, setNowMs] = useState(0);
  const [tab, setTab] = useState<PortalTab>("home");
  const [checkInMsg, setCheckInMsg] = useState<{
    variant: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const checkInMutation = useMutation({
    meta: {
      pendingTitle: "Recording Check-In...",
      pendingMessage: "Validating your membership and current shift.",
    },
    mutationFn: () =>
      apiFetch<{ allowed: boolean; status: string; reason: string }>(
        "/api/attendance/checkin",
        {
          method: "POST",
          body: JSON.stringify({ source: "MEMBER_PORTAL" }),
        }
      ),
    onSuccess: (res) => {
      setCheckInMsg({
        variant:
          res.status === "ALLOWED"
            ? "success"
            : res.status === "DUES_WARNING"
              ? "warning"
              : "error",
        text: res.reason,
      });
      cache.invalidateAttendance();
      void refresh();
    },
    onError: (err) => {
      setCheckInMsg({
        variant: "error",
        text: err instanceof ApiError ? err.message : "Self check-in failed.",
      });
    },
  });

  if (sessionLoading || !session) {
    return (
      <div className="min-h-screen bg-background">
        <div className="min-h-screen max-w-[440px] mx-auto bg-background border-x border-outline-variant p-4 flex flex-col gap-4">
          <SkeletonBlock className="h-16 w-full rounded-lg" />
          <SkeletonBlock className="h-32 w-full rounded-lg" />
          <SkeletonBlock className="h-14 w-full rounded-lg" />
          <CardListSkeleton rows={3} />
        </div>
      </div>
    );
  }

  const member = session.member;
  const activeSub = member?.subscriptions[0] ?? null;
  const receipts = session.memberReceipts ?? [];
  const attendances = attendanceQuery.data?.attendances ?? [];
  const announcements = announcementsQuery.data?.announcements ?? [];

  const daysLeft =
    activeSub && nowMs > 0
      ? Math.max(
          0,
          Math.ceil(
            (new Date(activeSub.endDate).getTime() - nowMs) / (1000 * 60 * 60 * 24)
          )
        )
      : 0;
  const latestNotice = announcements[0] ?? null;

  return (
    <div className="min-h-screen bg-background text-on-background">
      <div className="min-h-screen max-w-[440px] mx-auto bg-background border-x border-outline-variant flex flex-col pb-20">
        {/* Top Mobile Header */}
        <header className="bg-sidebar text-on-sidebar border-b border-outline-variant px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-primary-container text-primary flex items-center justify-center text-[12px] font-semibold shrink-0">
              {getInitials(session.user.name)}
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-sidebar-muted block tabular-nums">
                {member ? `#${formatMemberDigits(member.memberCode)}` : "Member Portal"}
              </span>
              <h1 className="text-[16px] font-semibold text-on-sidebar truncate">
                {session.tenant?.name ?? "FitOps"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle compact />
            <button
              type="button"
              disabled={logoutMutation.isPending}
              onClick={() => logoutMutation.mutate()}
              aria-label="Sign Out"
              className="w-8 h-8 rounded-md border border-outline-variant bg-sidebar-surface text-on-sidebar flex items-center justify-center transition-colors hover:bg-surface disabled:opacity-60"
            >
              {logoutMutation.isPending ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <Icon name="logout" className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        {(session.memberships?.length ?? 0) > 1 && (
          <div className="bg-surface border-b border-outline-variant px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant shrink-0">
              Gym Switcher
            </span>
            <select
              aria-label="Switch linked gym"
              value={session.user.membershipId}
              disabled={switchMutation.isPending}
              onChange={(e) => switchMutation.mutate(e.target.value)}
              className="h-8 max-w-[240px] rounded-md border border-outline-variant bg-background px-2 text-[12px] font-medium text-on-surface"
            >
              {(session.memberships ?? []).map((m) => (
                <option key={m.membershipId} value={m.membershipId}>
                  {m.tenantName} ({m.role === "MEMBER" ? "Member" : m.employeeType ?? m.role})
                </option>
              ))}
            </select>
          </div>
        )}

        <main className="p-4 flex flex-col gap-4 flex-1">
          {tab === "home" && (
            <>
              {/* Membership Hero Card */}
              <Card padding="kpi" className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant block">
                      Current Plan
                    </span>
                    <h2 className="text-[16px] font-semibold text-on-surface">
                      {activeSub?.packageName ?? "No Active Plan"}
                    </h2>
                  </div>
                  <StatusPill
                    variant={
                      member?.status === "ACTIVE"
                        ? "success"
                        : member?.status === "EXPIRING_SOON"
                          ? "warning"
                          : "error"
                    }
                  >
                    {member?.status ?? "INACTIVE"}
                  </StatusPill>
                </div>

                <div className="bg-surface-subtle border border-outline-variant rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] text-on-surface tabular-nums">
                    {activeSub
                      ? `Valid till ${formatShortDate(activeSub.endDate)} (${daysLeft} days left)`
                      : "Please visit reception to renew"}
                  </span>
                  <span
                    className={`text-[12px] font-semibold tabular-nums ${
                      (activeSub?.balanceDue ?? 0) > 0
                        ? "text-on-error-container"
                        : "text-on-success-container"
                    }`}
                  >
                    Dues: {formatPKR(activeSub?.balanceDue ?? 0)}
                  </span>
                </div>
              </Card>

              {/* Self Check-In Button */}
              <button
                type="button"
                disabled={checkInMutation.isPending}
                onClick={() => {
                  setCheckInMsg(null);
                  checkInMutation.mutate();
                }}
                className="w-full bg-primary hover:bg-primary-hover text-on-primary rounded-lg p-4 flex items-center gap-3 text-left transition-all duration-150 active:scale-[0.99] disabled:opacity-60"
              >
                <div className="w-10 h-10 rounded-md bg-primary-hover flex items-center justify-center shrink-0">
                  {checkInMutation.isPending ? (
                    <Spinner className="h-5 w-5 text-on-primary" />
                  ) : (
                    <Icon name="qr" className="h-5 w-5 text-on-primary" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[14px] font-semibold text-on-primary block">
                    {checkInMutation.isPending
                      ? "Checking In..."
                      : "Mark Attendance at Gym"}
                  </span>
                  <span className="text-[12px] text-primary-container block">
                    Validate active plan &amp; current gender shift
                  </span>
                </div>
                <Icon name="arrowRight" className="h-4 w-4 text-on-primary shrink-0" />
              </button>

              {checkInMsg && (
                <div
                  className={`rounded-md border p-3 text-[13px] ${
                    checkInMsg.variant === "success"
                      ? "border-success/40 bg-success-container text-on-success-container"
                      : checkInMsg.variant === "warning"
                        ? "border-warning/40 bg-warning-container text-on-warning-container"
                        : "border-error/40 bg-error-container text-on-error-container"
                  }`}
                >
                  {checkInMsg.text}
                </div>
              )}

              {/* Quick Stats */}
              <section className="grid grid-cols-2 gap-3">
                <Card padding="kpi" className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Recent Visits
                  </span>
                  {attendanceQuery.isLoading ? (
                    <SkeletonBlock className="h-7 w-20" />
                  ) : (
                    <span className="text-[22px] font-semibold text-on-surface tabular-nums">
                      {attendances.length} Days
                    </span>
                  )}
                </Card>
                <Card padding="kpi" className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Last Payment
                  </span>
                  <span className="text-[18px] font-semibold text-on-surface tabular-nums">
                    {receipts[0] ? formatPKR(receipts[0].amount) : "Rs. 0"}
                  </span>
                  <span className="text-[12px] text-on-surface-variant">
                    {receipts[0]
                      ? formatPaymentMethod(receipts[0].paymentMethod)
                      : "—"}
                  </span>
                </Card>
              </section>

              {/* Latest Notice */}
              {latestNotice && (
                <section className="bg-warning-container border border-warning/40 rounded-lg p-3.5 flex items-start gap-2.5">
                  <Icon
                    name="campaign"
                    className="h-4 w-4 text-on-warning-container shrink-0 mt-0.5"
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-on-warning-container">
                      {latestNotice.title}
                    </p>
                    <p className="text-[12px] text-on-warning-container">
                      {latestNotice.body}
                    </p>
                  </div>
                </section>
              )}

              {/* Recent Visits Preview */}
              <Card padding="kpi" className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-on-surface">
                    Recent Visits
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab("attendance")}
                    className="text-[12px] font-semibold text-primary hover:underline"
                  >
                    View All
                  </button>
                </div>
                {attendanceQuery.isLoading ? (
                  <CardListSkeleton rows={3} />
                ) : (
                  <div className="divide-y divide-outline-variant">
                    {attendances.slice(0, 3).map((a) => (
                      <div
                        key={a.id}
                        className="py-2.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-[12px] text-on-surface tabular-nums">
                          {formatDateTime(a.checkedInAt)}
                        </span>
                        <StatusPill
                          variant={
                            a.status === "ALLOWED"
                              ? "success"
                              : a.status === "DUES_WARNING"
                                ? "warning"
                                : "error"
                          }
                        >
                          {a.status}
                        </StatusPill>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}

          {tab === "attendance" && (
            <Card padding="kpi" className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-on-surface">
                Attendance History
              </h2>
              {attendanceQuery.isLoading ? (
                <CardListSkeleton rows={4} />
              ) : (
                <div className="divide-y divide-outline-variant">
                  {attendances.length === 0 ? (
                    <p className="text-[13px] text-on-surface-variant py-4">
                      No attendance logs yet.
                    </p>
                  ) : (
                    attendances.map((a) => (
                      <div
                        key={a.id}
                        className="py-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-[13px] text-on-surface tabular-nums">
                            {formatDateTime(a.checkedInAt)}
                          </p>
                          <p className="text-[12px] text-on-surface-variant">
                            {a.source} {a.note ? `· ${a.note}` : ""}
                          </p>
                        </div>
                        <StatusPill
                          variant={
                            a.status === "ALLOWED"
                              ? "success"
                              : a.status === "DUES_WARNING"
                                ? "warning"
                                : "error"
                          }
                        >
                          {a.status}
                        </StatusPill>
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          )}

          {tab === "payments" && (
            <Card padding="kpi" className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-on-surface">
                Payment Receipts
              </h2>
              <div className="divide-y divide-outline-variant">
                {receipts.length === 0 ? (
                  <p className="text-[13px] text-on-surface-variant py-4">
                    No payment receipts recorded.
                  </p>
                ) : (
                  receipts.map((r) => (
                    <div
                      key={r.id}
                      className="py-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Tag>#{r.txnCode}</Tag>
                          <span className="text-[12px] font-semibold text-on-surface">
                            {formatPaymentMethod(r.paymentMethod)}
                          </span>
                        </div>
                        <p className="text-[12px] text-on-surface-variant truncate mt-0.5">
                          {r.description ?? r.type}
                        </p>
                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                          {formatShortDate(r.createdAt)}
                        </p>
                      </div>
                      <span className="text-[14px] font-semibold text-on-success-container tabular-nums shrink-0">
                        {formatPKR(r.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}

          {tab === "profile" && (
            <Card padding="kpi" className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-on-surface">
                Member Profile
              </h2>
              <div className="flex flex-col gap-2 text-[13px]">
                <div className="flex justify-between py-2 border-b border-outline-variant">
                  <span className="text-on-surface-variant">Full Name</span>
                  <span className="font-semibold text-on-surface">
                    {member?.name}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-outline-variant">
                  <span className="text-on-surface-variant">Member Code</span>
                  <Tag>#{formatMemberDigits(member?.memberCode)}</Tag>
                </div>
                <div className="flex justify-between py-2 border-b border-outline-variant">
                  <span className="text-on-surface-variant">Phone</span>
                  <span className="text-on-surface tabular-nums">{member?.phone}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-outline-variant">
                  <span className="text-on-surface-variant">Shift</span>
                  <span className="text-on-surface">
                    {member?.gender === "FEMALE" ? "Ladies Shift" : "Gents Shift"}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-on-surface-variant">Branch</span>
                  <span className="text-on-surface">{session.branch?.name}</span>
                </div>
              </div>
            </Card>
          )}
        </main>

        {/* Bottom Mobile Tab Bar */}
        <nav
          aria-label="Member navigation"
          className="fixed bottom-0 left-0 right-0 max-w-[440px] mx-auto bg-surface border-t border-outline-variant px-2 py-2 grid grid-cols-4 gap-1"
        >
          {(
            [
              { id: "home", label: "Home", icon: "home" },
              { id: "attendance", label: "Visits", icon: "qr" },
              { id: "payments", label: "Receipts", icon: "receipt" },
              { id: "profile", label: "Profile", icon: "person" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-md transition-colors ${
                tab === item.id
                  ? "text-primary font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Icon name={item.icon} className="h-4 w-4" />
              <span className="text-[11px]">{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
