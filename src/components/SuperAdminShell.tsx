"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Skeleton";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiFetch, getInitials } from "@/lib/client-api";

export interface SuperAdminInfo {
  id: string;
  username: string;
  name: string;
  lastLoginAt: string | null;
}

const ADMIN_NAV_GROUPS: Array<{
  title: string;
  items: Array<{ href: string; label: string; icon: IconName }>;
}> = [
  {
    title: "PLATFORM",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/admin/gyms", label: "Gyms", icon: "building" },
    ],
  },
  {
    title: "SYSTEM",
    items: [{ href: "/admin/settings", label: "Settings", icon: "settings" }],
  },
];

function getAdminBreadcrumb(pathname: string): { section: string; page: string } {
  if (pathname.startsWith("/admin/gyms")) {
    return { section: "Platform", page: "Gyms" };
  }
  if (pathname.startsWith("/admin/settings")) {
    return { section: "System", page: "Settings" };
  }
  return { section: "Platform", page: "Dashboard" };
}

export function SuperAdminShell({
  admin,
  children,
}: {
  admin: SuperAdminInfo;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch("/api/admin/auth/logout", { method: "POST" }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["admin"] });
      router.replace("/admin");
    },
  });

  const crumbs = getAdminBreadcrumb(pathname);

  function renderNavGroups(onNavigate?: () => void) {
    return (
      <nav aria-label="Super admin navigation" className="flex flex-col">
        {ADMIN_NAV_GROUPS.map((group, gIdx) => (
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
                  pathname.startsWith(`${item.href}/`);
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

  function renderFooter() {
    return (
      <div className="rounded-md border border-outline-variant bg-sidebar-surface/70 p-2 flex items-center gap-2">
        <div className="w-7 h-7 rounded-full bg-primary-container text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
          {getInitials(admin.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-on-sidebar truncate leading-tight">
            {admin.name}
          </p>
          <p className="text-[11px] text-sidebar-muted truncate leading-tight">
            @{admin.username} · Root
          </p>
        </div>
        <button
          type="button"
          onClick={() => logoutMutation.mutate()}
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
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="8" height="8" rx="2" fill="#FFFFFF" />
                <rect x="13" y="3" width="8" height="8" rx="2" fill="#E8EEFC" />
                <rect x="3" y="13" width="8" height="8" rx="2" fill="#E8EEFC" />
                <path
                  d="M13 17H21M17 13V21"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-on-sidebar truncate">
              FitOps
            </span>
          </Link>

          <div className="w-full rounded-md border border-outline-variant bg-sidebar-surface/80 px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <span className="text-[12px] font-medium text-on-sidebar truncate">
              Super Admin
            </span>
            <Tag>ROOT</Tag>
          </div>

          {renderNavGroups()}
        </div>

        <div className="p-3.5 border-t border-outline-variant">
          {renderFooter()}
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
            <span className="text-[14px] font-semibold text-on-sidebar truncate">
              {crumbs.page}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <StatusPill variant="primary">Root Admin</StatusPill>
            <ThemeToggle compact />
          </div>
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
                  FitOps Super Admin
                </span>
                <Tag>ROOT</Tag>
              </div>
              {renderNavGroups(() => setMobileNavOpen(false))}
            </div>
            <div className="pt-3 border-t border-outline-variant">
              {renderFooter()}
            </div>
          </div>
        </div>
      )}

      {/* Right Content Area */}
      <div className="flex-1 min-w-0 lg:h-screen flex flex-col overflow-hidden">
        <header className="hidden lg:flex h-14 shrink-0 bg-surface border-b border-outline-variant px-6 items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 min-w-0 text-[13px]"
          >
            <span className="text-on-surface-variant truncate">FitOps Admin</span>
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
            <StatusPill variant="primary">Platform Control</StatusPill>
            <ThemeToggle compact />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6 flex flex-col gap-4 sm:gap-5">
          {children}
        </main>
      </div>
    </div>
  );
}
