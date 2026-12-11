"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Kbd, StatusPill, Tag } from "@/components/ui/StatusPill";
import { Spinner } from "@/components/ui/Skeleton";
import { formatMemberDigits, formatPKR } from "@/lib/client-api";
import { useMembersQuery } from "@/lib/queries";

const QUICK_ROUTES = [
  { href: "/dashboard", label: "Dashboard", section: "Operations" },
  { href: "/members/new", label: "Register New Member", section: "Operations" },
  { href: "/attendance", label: "Attendance Check-In", section: "Administration" },
  { href: "/walk-ins", label: "Walk-In Day Passes", section: "Operations" },
  { href: "/expenses", label: "Expenses Ledger", section: "Finance" },
  { href: "/reports", label: "Monthly Closing P&L", section: "Finance" },
  { href: "/employees", label: "Employees & Trainers", section: "Administration" },
  { href: "/settings", label: "Branch Settings", section: "Administration" },
];

export function CommandSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 180);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const membersQuery = useMembersQuery(
    {
      ...(debounced ? { search: debounced } : {}),
      limit: "6",
    },
    open
  );

  const members = membersQuery.data?.members ?? [];
  const filteredRoutes = QUICK_ROUTES.filter((r) =>
    !query.trim()
      ? true
      : r.label.toLowerCase().includes(query.trim().toLowerCase()) ||
        r.section.toLowerCase().includes(query.trim().toLowerCase())
  );

  function goTo(href: string) {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
      title="Quick Search"
      description="Jump to any member profile, code, phone number, or workspace screen."
      maxWidth="md"
    >
      <div className="flex flex-col gap-4">
        <Input
          autoFocus
          inputSize="lg"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type member name, phone (03...), ID (001), or page..."
          leftIcon={<Icon name="search" className="h-4 w-4" />}
          rightAction={
            membersQuery.isFetching ? (
              <Spinner className="h-4 w-4 text-primary" />
            ) : (
              <Kbd>ESC</Kbd>
            )
          }
        />

        <div className="flex flex-col gap-3 max-h-80 overflow-y-auto">
          <div className="flex flex-col gap-1">
            <span className="px-2 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Members {debounced ? `matching "${debounced}"` : "Recent"}
            </span>
            {members.length === 0 ? (
              <p className="px-2 py-2 text-[12px] text-on-surface-variant">
                {membersQuery.isLoading ? "Searching members..." : "No matching members."}
              </p>
            ) : (
              members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => goTo(`/members/${m.id}`)}
                  className="w-full text-left px-2.5 py-2 rounded-md hover:bg-surface-subtle flex items-center justify-between gap-3 transition-colors duration-150"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <Tag>#{formatMemberDigits(m.memberCode)}</Tag>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-on-surface truncate">
                        {m.name}
                      </p>
                      <p className="text-[11px] text-on-surface-variant tabular-nums">
                        {m.phone}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(m.latestSubscription?.balanceDue ?? 0) > 0 && (
                      <span className="text-[11px] font-semibold text-on-error-container tabular-nums">
                        Due {formatPKR(m.latestSubscription?.balanceDue ?? 0)}
                      </span>
                    )}
                    <StatusPill
                      variant={
                        m.status === "ACTIVE"
                          ? "success"
                          : m.status === "EXPIRING_SOON"
                            ? "warning"
                            : "error"
                      }
                    >
                      {m.status}
                    </StatusPill>
                  </div>
                </button>
              ))
            )}
          </div>

          {filteredRoutes.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-outline-variant pt-2.5">
              <span className="px-2 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Navigation
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {filteredRoutes.map((route) => (
                  <button
                    key={route.href}
                    type="button"
                    onClick={() => goTo(route.href)}
                    className="text-left px-2.5 py-1.5 rounded-md hover:bg-surface-subtle flex items-center justify-between gap-2 transition-colors duration-150"
                  >
                    <span className="text-[13px] font-medium text-on-surface truncate">
                      {route.label}
                    </span>
                    <span className="text-[11px] text-on-surface-variant shrink-0">
                      {route.section}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
