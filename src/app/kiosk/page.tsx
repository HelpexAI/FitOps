"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { CardListSkeleton, SkeletonBlock, Spinner } from "@/components/ui/Skeleton";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  ApiError,
  apiFetch,
  formatMemberDigits,
  formatPKR,
  formatTimeOnly,
  getInitials,
} from "@/lib/client-api";
import { useAttendanceFeedQuery, useInvalidateFitOpsCache } from "@/lib/queries";
import { evaluateBranchShift } from "@/lib/shift";
import { useAuthSession } from "@/lib/useAuthSession";

interface CheckInResult {
  allowed: boolean;
  status: "ALLOWED" | "DUES_WARNING" | "BLOCKED_SHIFT" | "BLOCKED_EXPIRED";
  reason: string;
  member: {
    id: string;
    memberCode: string;
    name: string;
    phone: string;
    gender: "MALE" | "FEMALE";
    status: string;
  };
  subscription: {
    id: string;
    packageName: string;
    endDate: string;
    daysRemaining: number;
    balanceDue: number;
    status: string;
  } | null;
  attendance: {
    checkedInAt: string;
  };
}

export default function KioskPage() {
  const { data: session, loading: sessionLoading } = useAuthSession({
    requireStaff: true,
  });
  const cache = useInvalidateFitOpsCache();
  const feedQuery = useAttendanceFeedQuery(Boolean(session));

  const [query, setQuery] = useState("");
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [clockText, setClockText] = useState("");

  useEffect(() => {
    const updateClock = () => {
      setClockText(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Karachi",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }).format(new Date())
      );
    };
    const initialTimer = setTimeout(updateClock, 0);
    const interval = setInterval(updateClock, 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, []);

  const shiftLabel = useMemo(() => {
    if (!session?.branch) return "Active Shift";
    const evalMale = evaluateBranchShift(
      session.branch.weeklyTimings,
      session.branch.enforceGenderShifts,
      "MALE"
    );
    return evalMale.activeShiftLabel;
  }, [session]);

  const checkInMutation = useMutation({
    mutationFn: ({
      lookup,
      overrideShift,
      clearInput,
    }: {
      lookup: string;
      overrideShift: boolean;
      clearInput: boolean;
    }) =>
      apiFetch<CheckInResult>("/api/attendance/checkin", {
        method: "POST",
        body: JSON.stringify({
          query: lookup,
          source: "KIOSK",
          overrideShift,
        }),
      }).then((res) => ({ res, clearInput })),
    onSuccess: async ({ res, clearInput }) => {
      setResult(res);
      if (clearInput) setQuery("");
      await cache.invalidateAttendance();
    },
  });

  function submitCheckIn(overrideShift = false, customQuery?: string) {
    const lookup = (customQuery ?? query).trim();
    if (!lookup) return;
    checkInMutation.mutate({
      lookup,
      overrideShift,
      clearInput: !customQuery,
    });
  }

  if (sessionLoading || !session) {
    return (
      <main className="min-h-screen bg-background flex flex-col">
        <div className="bg-sidebar h-14 px-5 flex items-center justify-between border-b border-outline-variant">
          <SkeletonBlock className="h-7 w-52 bg-sidebar-surface" />
          <SkeletonBlock className="h-8 w-44 bg-sidebar-surface" />
        </div>
        <div className="p-5 grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-5">
          <SkeletonBlock className="h-72 w-full rounded-lg" />
          <CardListSkeleton rows={5} />
        </div>
      </main>
    );
  }

  const canOverride =
    session.user.role === "OWNER" || session.user.role === "MANAGER";
  const feed = feedQuery.data?.attendances ?? [];
  const checkInError =
    checkInMutation.error instanceof ApiError
      ? checkInMutation.error.message
      : checkInMutation.error
        ? "Member lookup failed."
        : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Top Kiosk Bar */}
      <header className="h-14 shrink-0 bg-sidebar text-on-sidebar px-5 border-b border-outline-variant flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
            <Icon name="qr" className="h-4 w-4 text-on-primary" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[15px] font-semibold text-on-sidebar truncate">
              {session.tenant?.name ?? "FitOps"}
            </span>
            <span className="hidden sm:inline text-[12px] text-sidebar-muted truncate">
              · Kiosk · {session.branch?.name}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 bg-sidebar-surface border border-outline-variant px-2.5 h-8 rounded-md">
            <Icon name="schedule" className="h-3.5 w-3.5 text-sidebar-muted" />
            <span className="text-[12px] font-semibold text-on-sidebar tabular-nums">
              {clockText || "—"} PKT
            </span>
          </div>

          <StatusPill variant="success">{shiftLabel}</StatusPill>
          <ThemeToggle compact />

          <Link
            href="/dashboard"
            className="h-8 px-2.5 rounded-md border border-outline-variant bg-sidebar-surface text-sidebar-muted hover:text-on-sidebar text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
          >
            <Icon name="lock" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit to Admin</span>
          </Link>
        </div>
      </header>

      {/* Split Kiosk Workspace */}
      <main className="flex-1 p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-5 items-start">
        {/* Left 55%: Lookup + Result Card */}
        <section className="flex flex-col gap-5">
          <Card padding="md" className="flex flex-col gap-3">
            <label
              htmlFor="kiosk-search-input"
              className="text-[12px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Fast Member Lookup
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitCheckIn(false);
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-2.5"
            >
              <Input
                id="kiosk-search-input"
                inputSize="lg"
                containerClassName="flex-1 min-w-0 w-full"
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter Phone (0321...), Member ID (001), or Scan QR"
                leftIcon={<Icon name="search" className="h-4 w-4" />}
                className="tabular-nums"
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={checkInMutation.isPending}
                className="w-full sm:w-auto shrink-0"
              >
                {!checkInMutation.isPending && (
                  <Icon name="check" className="h-4 w-4" />
                )}
                <span>{checkInMutation.isPending ? "Checking..." : "Check In"}</span>
              </Button>
            </form>

            {checkInError && (
              <div className="rounded-md border border-error/40 bg-error-container px-3 py-2 text-[12px] text-on-error-container">
                {checkInError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-on-surface-variant">
                Quick lookup:
              </span>
              {["001", "002", "003", "011"].map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={checkInMutation.isPending}
                  onClick={() => submitCheckIn(false, code)}
                  className="px-2 py-0.5 rounded border border-outline-variant bg-surface-subtle text-[11px] font-semibold text-on-surface hover:border-primary tabular-nums transition-colors disabled:opacity-60"
                >
                  #{code}
                </button>
              ))}
            </div>
          </Card>

          {/* Dynamic Check-In Outcome Card */}
          {checkInMutation.isPending ? (
            <Card padding="md" className="flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <SkeletonBlock className="h-14 w-14 rounded-full" />
                <div className="flex flex-col gap-2">
                  <SkeletonBlock className="h-5 w-48" />
                  <SkeletonBlock className="h-4 w-32" />
                </div>
              </div>
              <SkeletonBlock className="h-12 w-full" />
            </Card>
          ) : result ? (
            <Card
              padding="md"
              className={`flex flex-col gap-4 border-2 ${
                result.status === "ALLOWED"
                  ? "border-success"
                  : result.status === "DUES_WARNING"
                    ? "border-warning"
                    : "border-error"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center text-[16px] font-semibold shrink-0">
                    {getInitials(result.member.name)}
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[18px] font-semibold text-on-surface">
                        {result.member.name}
                      </h2>
                      <Tag>#{formatMemberDigits(result.member.memberCode)}</Tag>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill variant="neutral">
                        {result.member.gender === "FEMALE"
                          ? "Ladies Shift"
                          : "Gents Shift"}
                      </StatusPill>
                      <span className="text-[12px] text-on-surface-variant tabular-nums">
                        {result.member.phone}
                      </span>
                    </div>
                  </div>
                </div>

                {result.status === "ALLOWED" && (
                  <StatusPill variant="success" symbol="•">
                    Allowed
                  </StatusPill>
                )}
                {result.status === "DUES_WARNING" && (
                  <StatusPill variant="warning" symbol="▲">
                    Dues Pending
                  </StatusPill>
                )}
                {(result.status === "BLOCKED_SHIFT" ||
                  result.status === "BLOCKED_EXPIRED") && (
                  <StatusPill variant="error" symbol="▼">
                    {result.status === "BLOCKED_SHIFT"
                      ? "Blocked Shift"
                      : "Blocked Expired"}
                  </StatusPill>
                )}
              </div>

              {result.status === "ALLOWED" && (
                <div className="bg-success-container border border-success/30 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-on-success-container tabular-nums">
                    Package Active · {result.subscription?.daysRemaining ?? 0} Days Left
                  </span>
                  <span className="text-[12px] font-medium text-on-success-container tabular-nums">
                    Checked In at {formatTimeOnly(result.attendance.checkedInAt)}
                  </span>
                </div>
              )}

              {result.status === "DUES_WARNING" && (
                <div className="bg-warning-container border border-warning/40 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="text-[13px] font-semibold text-on-warning-container tabular-nums">
                      Due: {formatPKR(result.subscription?.balanceDue ?? 0)} — Allowed with Reminder
                    </span>
                    <span className="text-[12px] text-on-warning-container">
                      {result.subscription?.packageName} · Collect balance at front desk
                    </span>
                  </div>
                  <Link
                    href={`/members/${result.member.id}`}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    Collect Now
                  </Link>
                </div>
              )}

              {(result.status === "BLOCKED_SHIFT" ||
                result.status === "BLOCKED_EXPIRED") && (
                <div className="bg-error-container border border-error/40 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="text-[13px] font-semibold text-on-error-container">
                      {result.reason}
                    </span>
                    <span className="text-[12px] text-on-error-container">
                      {result.status === "BLOCKED_SHIFT"
                        ? "Check-in denied by gender shift policy."
                        : "Renew membership before allowing floor entry."}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {result.status === "BLOCKED_SHIFT" && canOverride && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => submitCheckIn(true, result.member.memberCode)}
                      >
                        Manager Override
                      </Button>
                    )}
                    <Link
                      href={`/members/${result.member.id}`}
                      className={buttonVariants({ variant: "primary", size: "sm" })}
                    >
                      Open Profile
                    </Link>
                  </div>
                </div>
              )}
            </Card>
          ) : (
            <Card padding="md" className="text-center flex flex-col gap-1 py-8">
              <p className="text-[14px] font-semibold text-on-surface">
                Ready for Member Check-In
              </p>
              <p className="text-[13px] text-on-surface-variant">
                Enter a member ID (e.g. 001) or phone number above to validate subscription status, pending dues, and active gender shift.
              </p>
            </Card>
          )}
        </section>

        {/* Right 45%: Live Feed */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-outline-variant bg-background/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-success shrink-0" />
              <h2 className="text-[14px] font-semibold text-on-surface tabular-nums">
                Today&apos;s Check-Ins ({feed.length})
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              {feedQuery.isFetching && <Spinner className="h-3.5 w-3.5 text-primary" />}
              Live Feed
            </span>
          </div>

          <div className="divide-y divide-outline-variant max-h-[600px] overflow-y-auto">
            {feedQuery.isLoading ? (
              <div className="p-4">
                <CardListSkeleton rows={5} />
              </div>
            ) : feed.length === 0 ? (
              <p className="p-5 text-[13px] text-on-surface-variant">
                No check-ins logged yet today.
              </p>
            ) : (
              feed.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/60 transition-colors"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/members/${item.member.id}`}
                      className="text-[13px] font-semibold text-on-surface hover:text-primary truncate block"
                    >
                      {item.member.name}
                    </Link>
                    <p className="text-[11px] text-on-surface-variant tabular-nums">
                      #{formatMemberDigits(item.member.memberCode)} · {formatTimeOnly(item.checkedInAt)}
                      {item.note ? ` · ${item.note}` : ""}
                    </p>
                  </div>
                  {item.status === "ALLOWED" && (
                    <StatusPill variant="success">Allowed</StatusPill>
                  )}
                  {item.status === "DUES_WARNING" && (
                    <StatusPill variant="warning">Dues Pending</StatusPill>
                  )}
                  {(item.status === "BLOCKED_SHIFT" ||
                    item.status === "BLOCKED_EXPIRED") && (
                    <StatusPill variant="error">
                      {item.status === "BLOCKED_SHIFT" ? "Blocked Shift" : "Expired"}
                    </StatusPill>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>
      </main>
    </div>
  );
}
