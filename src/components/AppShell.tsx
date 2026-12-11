"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CommandSearch } from "@/components/CommandSearch";
import { FitOpsLogo } from "@/components/FitOpsLogo";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Skeleton";
import { Kbd, StatusPill, Tag } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiFetch, getInitials } from "@/lib/client-api";
import { useLogoutMutation } from "@/lib/queries";
import { evaluateBranchShift } from "@/lib/shift";
import type { AuthMeResponse } from "@/lib/useAuthSession";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  permission?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "OPERATIONS",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/members", label: "Members", icon: "group", permission: "registerMembers" },
      { href: "/walk-ins", label: "Walk-Ins", icon: "walk", permission: "collectFees" },
    ],
  },
  {
    title: "FINANCE",
    items: [
      { href: "/expenses", label: "Expenses", icon: "receipt", permission: "logExpenses" },
      { href: "/reports", label: "Reports", icon: "chart", permission: "viewReports" },
    ],
  },
  {
    title: "ADMINISTRATION",
    items: [
      { href: "/employees", label: "Employees", icon: "badge", permission: "manageStaff" },
      { href: "/attendance", label: "Attendance", icon: "qr", permission: "markAttendance" },
      { href: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];

function getBreadcrumbMeta(pathname: string): { section: string; page: string } {
  if (pathname.startsWith("/members/new")) {
    return { section: "Operations", page: "New Member" };
  }
  if (pathname.startsWith("/members/")) {
    return { section: "Operations", page: "Member Ledger" };
  }
  if (pathname.startsWith("/members")) {
    return { section: "Operations", page: "Members" };
  }
  if (pathname.startsWith("/walk-ins")) {
    return { section: "Operations", page: "Walk-Ins" };
  }
  if (pathname.startsWith("/expenses")) {
    return { section: "Finance", page: "Expenses" };
  }
  if (pathname.startsWith("/reports")) {
    return { section: "Finance", page: "Reports" };
  }
  if (pathname.startsWith("/employees") || pathname.startsWith("/staff")) {
    return { section: "Administration", page: "Employees" };
  }
  if (pathname.startsWith("/attendance")) {
    return { section: "Administration", page: "Attendance" };
  }
  if (pathname.startsWith("/settings")) {
    return { section: "Administration", page: "Settings" };
  }
  return { section: "Operations", page: "Dashboard" };
}

interface AppShellProps {
  session: AuthMeResponse;
  children: React.ReactNode;
}

export function AppShell({ session, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const logoutMutation = useLogoutMutation();

  const switchMutation = useMutation({
    mutationFn: (membershipId: string) =>
      apiFetch<{ redirectTo: string }>("/api/auth/switch-workspace", {
        method: "POST",
        body: JSON.stringify({ membershipId }),
      }),
    onSuccess: (res) => {
      queryClient.clear();
      router.replace(res.redirectTo);
      router.refresh();
    },
  });

  const { user, tenant, branch } = session;
  const memberships = session.memberships ?? [];
  const crumbs = getBreadcrumbMeta(pathname);

  const visibleGroups = useMemo(() => {
    const canSee = (item: NavItem) => {
      if (!item.permission) return true;
      if (user.role === "OWNER") return true;
      if (item.href === "/members") {
        return Boolean(
          user.permissions.registerMembers ||
            user.permissions.collectFees ||
            user.permissions.markAttendance ||
            user.permissions.viewReports
        );
      }
      if (item.href === "/walk-ins") {
        return Boolean(
          user.permissions.collectFees || user.permissions.markAttendance
        );
      }
      if (item.href === "/expenses") {
        return Boolean(
          user.permissions.logExpenses || user.permissions.viewReports
        );
      }
      return Boolean(user.permissions[item.permission]);
    };

    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(canSee),
    })).filter((group) => group.items.length > 0);
  }, [user.permissions, user.role]);

  const shiftBadge = useMemo(() => {
    if (!branch) return null;
    const gentsCheck = evaluateBranchShift(
      branch.weeklyTimings,
      branch.enforceGenderShifts,
      "MALE"
    );
    const ladiesCheck = evaluateBranchShift(
      branch.weeklyTimings,
      branch.enforceGenderShifts,
      "FEMALE"
    );

    if (gentsCheck.activePolicy === "CLOSED") {
      return { variant: "error" as const, text: "Sunday Closed" };
    }
    if (gentsCheck.activePolicy === "OFF_HOURS") {
      return { variant: "neutral" as const, text: gentsCheck.activeShiftLabel };
    }
    if (gentsCheck.activePolicy === "LADIES_ONLY" && ladiesCheck.allowed) {
      return {
        variant: "warning" as const,
        text: ladiesCheck.activeShiftLabel,
      };
    }
    if (gentsCheck.activePolicy === "GENTS_ONLY" && gentsCheck.allowed) {
      return {
        variant: "success" as const,
        text: gentsCheck.activeShiftLabel,
      };
    }
    return {
      variant: "primary" as const,
      text: gentsCheck.activeShiftLabel,
    };
  }, [branch]);

  async function handleLogout() {
    await logoutMutation.mutateAsync();
    router.replace("/login");
  }

  const isAttendanceFullScreen =
    pathname.startsWith("/attendance") &&
    Boolean(branch?.weeklyTimings?.attendanceFullScreen);

  if (isAttendanceFullScreen) {
    return <>{children}</>;
  }

  function renderNavGroups(onNavigate?: () => void) {
    return (
      <nav aria-label="Main navigation" className="flex flex-col">
        {visibleGroups.map((group, gIdx) => (
          <div
            key={group.title}
            className={
              gIdx > 0 ? "border-t border-outline-variant/70 pt-2.5 mt-2.5" : ""
            }
          >
            <span className="block px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
              {group.title}
            </span>
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={`relative flex items-center gap-2.5 px-2.5 py-2 lg:py-1.5 rounded-md text-[13px] transition-colors duration-150 ${
                      active
                        ? "bg-primary-container text-primary font-semibold border border-primary/25"
                        : "text-on-sidebar/80 hover:text-on-sidebar hover:bg-sidebar-surface border border-transparent font-medium"
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-primary"
                      />
                    )}
                    <Icon
                      name={item.icon}
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-primary" : "text-sidebar-muted"
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    );
  }

  function renderUserFooter() {
    return (
      <div className="rounded-md border border-outline-variant bg-sidebar-surface/70 p-2 flex items-center gap-2">
        <div className="w-7 h-7 rounded-full bg-primary-container text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
          {getInitials(user.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-on-sidebar truncate leading-tight">
            {user.name}
          </p>
          <p className="text-[11px] text-sidebar-muted truncate leading-tight">
            {user.role} · {branch?.city ?? "Islamabad"}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={logoutMutation.isPending}
          title="Sign Out"
          aria-label="Sign Out"
          className="h-7 w-7 rounded-md text-sidebar-muted hover:text-on-sidebar hover:bg-surface inline-flex items-center justify-center transition-colors duration-150 shrink-0"
        >
          {logoutMutation.isPending ? (
            <Spinner className="h-3.5 w-3.5" />
          ) : (
            <Icon name="logout" className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-background text-on-background">
      {/* Persistent Desktop Left Sidebar (248px, zero scroller) */}
      <aside className="hidden lg:flex w-[248px] shrink-0 bg-sidebar text-on-sidebar h-screen overflow-hidden flex-col justify-between border-r border-outline-variant">
        <div className="pt-4 px-4 pb-3 flex flex-col gap-3.5">
          <Link href="/" className="flex items-center gap-2.5 min-w-0 px-1">
            <FitOpsLogo size="md" rounded="md" />
            <span className="text-[15px] font-semibold tracking-tight text-on-sidebar truncate">
              {tenant?.name ?? "FitOps"}
            </span>
          </Link>

          <div className="w-full rounded-md border border-outline-variant bg-sidebar-surface/80 px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <span className="text-[12px] font-medium text-on-sidebar truncate">
              {branch?.name ?? "Main Branch"}
            </span>
            <Tag>{branch?.code ?? "HQ"}</Tag>
          </div>

          {memberships.length > 1 && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="desktop-gym-switcher"
                className="px-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-muted"
              >
                Switch Gym / Portal
              </label>
              <select
                id="desktop-gym-switcher"
                value={user.membershipId}
                disabled={switchMutation.isPending}
                onChange={(e) => switchMutation.mutate(e.target.value)}
                className="h-8 w-full rounded-md border border-outline-variant bg-surface px-2 text-[12px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {memberships.map((m) => (
                  <option key={m.membershipId} value={m.membershipId}>
                    {m.tenantName} ({m.role === "MEMBER" ? "Member Portal" : m.employeeType ?? m.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          {renderNavGroups()}
        </div>

        <div className="p-3.5 border-t border-outline-variant">
          {renderUserFooter()}
        </div>
      </aside>

      {/* Mobile Sticky Top Header + Slide-Over Navigation Drawer */}
      <div className="lg:hidden sticky top-0 z-30 bg-sidebar text-on-sidebar border-b border-outline-variant">
        <div className="h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={mobileNavOpen}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-outline-variant bg-sidebar-surface text-on-sidebar shrink-0"
            >
              <Icon name={mobileNavOpen ? "close" : "menu"} className="h-4 w-4" />
            </button>
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <FitOpsLogo size="sm" rounded="md" />
              <span className="text-[14px] font-semibold text-on-sidebar truncate">
                {crumbs.page}
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search members"
              className="h-8 w-8 rounded-md border border-outline-variant bg-sidebar-surface text-on-sidebar inline-flex items-center justify-center"
            >
              <Icon name="search" className="h-3.5 w-3.5" />
            </button>
            <ThemeToggle compact />
          </div>
        </div>

        {/* Compact mobile sub-bar with branch & active shift */}
        <div className="px-4 py-2 bg-surface border-t border-outline-variant flex items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-1.5 min-w-0 text-on-surface-variant">
            <span className="truncate font-medium text-on-surface">
              {branch?.name ?? "Main Branch"}
            </span>
            <Tag>{branch?.code ?? "HQ"}</Tag>
          </div>
          {shiftBadge && (
            <StatusPill variant={shiftBadge.variant}>{shiftBadge.text}</StatusPill>
          )}
        </div>
      </div>

      {mobileNavOpen && (
        <div
          className="lg:hidden fixed inset-0 top-14 z-40 bg-background/80 backdrop-blur-[1px] flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[272px] max-w-[85vw] h-full bg-sidebar border-r border-outline-variant p-4 flex flex-col justify-between gap-4 overflow-y-auto"
          >
            <div className="flex flex-col gap-3">
              <div className="px-1 pb-2 border-b border-outline-variant flex items-center justify-between">
                <span className="text-[13px] font-semibold text-on-sidebar truncate">
                  {tenant?.name ?? "FitOps"}
                </span>
                <Tag>{branch?.code ?? "HQ"}</Tag>
              </div>
              {memberships.length > 1 && (
                <select
                  aria-label="Switch Gym or Portal"
                  value={user.membershipId}
                  disabled={switchMutation.isPending}
                  onChange={(e) => {
                    setMobileNavOpen(false);
                    switchMutation.mutate(e.target.value);
                  }}
                  className="h-8 w-full rounded-md border border-outline-variant bg-surface px-2 text-[12px] font-medium text-on-surface"
                >
                  {memberships.map((m) => (
                    <option key={m.membershipId} value={m.membershipId}>
                      {m.tenantName} ({m.role === "MEMBER" ? "Member Portal" : m.employeeType ?? m.role})
                    </option>
                  ))}
                </select>
              )}
              {renderNavGroups(() => setMobileNavOpen(false))}
            </div>
            <div className="pt-3 border-t border-outline-variant">
              {renderUserFooter()}
            </div>
          </div>
        </div>
      )}

      {/* Right Content Area (Desktop h-14 Header + Independent Right Scroller) */}
      <div className="flex-1 min-w-0 lg:h-screen flex flex-col overflow-hidden">
        <header className="hidden lg:flex h-14 shrink-0 bg-surface border-b border-outline-variant px-6 items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 min-w-0 text-[13px]"
          >
            <span className="text-on-surface-variant truncate">
              {tenant?.name ?? "FitOps"}
            </span>
            <Icon
              name="chevronRight"
              className="h-3.5 w-3.5 text-on-surface-variant/70 shrink-0"
            />
            <span className="text-on-surface-variant shrink-0">
              {crumbs.section}
            </span>
            <Icon
              name="chevronRight"
              className="h-3.5 w-3.5 text-on-surface-variant/70 shrink-0"
            />
            <h1 className="font-semibold text-on-surface truncate">
              {crumbs.page}
            </h1>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {shiftBadge && (
              <StatusPill variant={shiftBadge.variant}>{shiftBadge.text}</StatusPill>
            )}

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="h-8 px-2.5 rounded-md border border-outline-variant bg-background/70 hover:bg-surface-subtle text-[12px] text-on-surface-variant inline-flex items-center gap-2 transition-colors duration-150 active:scale-[0.99]"
            >
              <Icon name="search" className="h-3.5 w-3.5" />
              <span>Search members...</span>
              <Kbd>⌘K</Kbd>
            </button>

            <ThemeToggle compact />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6 flex flex-col gap-4 sm:gap-5">
          {children}
        </main>
      </div>

      <CommandSearch open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
