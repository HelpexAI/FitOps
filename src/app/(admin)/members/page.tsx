"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CollectFeeModal, type CollectFeeMemberTarget } from "@/components/CollectFeeModal";
import { EditMemberModal, type EditableMemberData } from "@/components/EditMemberModal";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import {
  buildWhatsAppUrl,
  formatMemberDigits,
  formatPKR,
  formatShortDate,
  getInitials,
} from "@/lib/client-api";
import { type MemberSummary, useMembersQuery } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

type StatusTab = "ALL" | "ACTIVE" | "EXPIRING_SOON" | "DUES" | "EXPIRED";

const GENDER_OPTIONS = [
  { value: "ALL", label: "All Genders" },
  { value: "MALE", label: "Male (Gents)" },
  { value: "FEMALE", label: "Female (Ladies)" },
];

export default function MembersPage() {
  const router = useRouter();
  const { data: session } = useAuthSession({ requireStaff: true });

  const [tab, setTab] = useState<StatusTab>("ALL");
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState<string>("ALL");
  const [collectTarget, setCollectTarget] = useState<CollectFeeMemberTarget | null>(
    null
  );
  const [editTarget, setEditTarget] = useState<EditableMemberData | null>(null);

  const queryParams: Record<string, string> = { limit: "100" };
  if (search.trim()) queryParams.search = search.trim();
  if (genderFilter !== "ALL") queryParams.gender = genderFilter;
  if (tab === "ACTIVE" || tab === "EXPIRING_SOON" || tab === "EXPIRED") {
    queryParams.status = tab;
  } else if (tab === "DUES") {
    queryParams.duesOnly = "true";
  }

  const membersQuery = useMembersQuery(queryParams, Boolean(session));
  const members = membersQuery.data?.members ?? [];
  const total = membersQuery.data?.pagination.total ?? 0;

  function exportCsv() {
    const headers = [
      "Member Code",
      "Name",
      "Phone",
      "Gender",
      "Package",
      "Expiry",
      "Status",
      "Pending Dues (PKR)",
    ];
    const lines = [
      headers.join(","),
      ...members.map((m) =>
        [
          formatMemberDigits(m.memberCode),
          `"${m.name.replace(/"/g, '""')}"`,
          m.phone,
          m.gender,
          `"${m.latestSubscription?.packageName ?? ""}"`,
          m.latestSubscription
            ? formatShortDate(m.latestSubscription.endDate)
            : "",
          m.status,
          m.pendingBalance,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fitops-members.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns: DataTableColumn<MemberSummary>[] = [
    {
      key: "info",
      header: "Member",
      render: (m) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
            {getInitials(m.name)}
          </div>
          <div className="min-w-0">
            <Link
              href={`/members/${m.id}`}
              className="text-[13px] font-semibold text-on-surface hover:text-primary block truncate"
            >
              {m.name}
            </Link>
            <Tag className="mt-0.5">#{formatMemberDigits(m.memberCode)}</Tag>
          </div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact & Portal",
      render: (m) => (
        <div className="flex flex-col items-start gap-1">
          <span className="text-[13px] text-on-surface tabular-nums">
            {m.phone}
          </span>
          <StatusPill variant={m.userAccount ? "primary" : "neutral"}>
            {m.userAccount ? "Portal Active" : "No Login"}
          </StatusPill>
        </div>
      ),
    },
    {
      key: "gender",
      header: "Shift",
      render: (m) => (
        <StatusPill variant={m.gender === "FEMALE" ? "warning" : "neutral"}>
          {m.gender === "FEMALE" ? "Ladies" : "Gents"}
        </StatusPill>
      ),
    },
    {
      key: "package",
      header: "Package",
      render: (m) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] font-medium text-on-surface">
            {m.latestSubscription?.packageName ?? "No Plan"}
          </span>
          <span className="text-[12px] text-on-surface-variant tabular-nums">
            {m.latestSubscription
              ? `Exp: ${formatShortDate(m.latestSubscription.endDate)}`
              : "—"}
          </span>
        </div>
      ),
    },
    {
      key: "dues",
      header: "Status",
      align: "right",
      render: (m) => {
        if (m.pendingBalance > 0) {
          return (
            <StatusPill variant="error">
              Due: {formatPKR(m.pendingBalance)}
            </StatusPill>
          );
        }
        if (m.status === "EXPIRED") {
          return <StatusPill variant="error">Expired</StatusPill>;
        }
        if (m.status === "EXPIRING_SOON") {
          return <StatusPill variant="warning">Expiring Soon</StatusPill>;
        }
        return <StatusPill variant="success">Paid in Full</StatusPill>;
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (m) => {
        const waMsg =
          m.pendingBalance > 0
            ? `Assalam-o-Alaikum ${m.name}, reminder from ${session?.tenant?.name ?? "FitOps"} for pending balance of ${formatPKR(m.pendingBalance)}.`
            : `Assalam-o-Alaikum ${m.name}, reminder from ${session?.tenant?.name ?? "FitOps"} regarding your gym membership.`;
        return (
          <div
            className="inline-flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              variant={m.pendingBalance > 0 ? "primary" : "secondary"}
              size="sm"
              onClick={() =>
                setCollectTarget({
                  id: m.id,
                  name: m.name,
                  memberCode: m.memberCode,
                  latestSubscription: m.latestSubscription
                    ? {
                        id: m.latestSubscription.id,
                        packageName: m.latestSubscription.packageName,
                        balanceDue: m.latestSubscription.balanceDue,
                      }
                    : null,
                })
              }
            >
              Collect Fee
            </Button>
            <button
              type="button"
              onClick={() =>
                setEditTarget({
                  id: m.id,
                  memberCode: m.memberCode,
                  name: m.name,
                  phone: m.phone,
                  email: m.email,
                  emergencyPhone: m.emergencyPhone,
                  gender: m.gender,
                  assignedTrainer: m.assignedTrainer,
                  status: m.status,
                  notes: m.notes,
                  hasPortalAccount: Boolean(m.userAccount),
                })
              }
              title={`Edit ${m.name}`}
              aria-label={`Edit ${m.name}`}
              className="h-8 w-8 rounded-md border border-outline-variant bg-surface text-on-surface-variant hover:text-primary hover:border-primary/40 inline-flex items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <Icon name="edit" className="h-3.5 w-3.5" />
            </button>
            <a
              href={buildWhatsAppUrl(m.phone, waMsg)}
              target="_blank"
              rel="noopener noreferrer"
              title="Send WhatsApp Reminder"
              aria-label={`WhatsApp remind ${m.name}`}
              className="h-8 w-8 rounded-md border border-success/35 bg-success-container text-on-success-container hover:bg-success hover:text-on-success inline-flex items-center justify-center transition-colors duration-150 shrink-0"
            >
              <Icon name="chat" className="h-3.5 w-3.5" />
            </a>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <span className="text-[13px] text-on-surface-variant tabular-nums">
          {total} matching members in {session?.branch?.name ?? "Branch"}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={exportCsv}
            className="flex-1 sm:flex-initial"
          >
            <Icon name="download" className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
          <Link
            href="/members/new"
            className={`${buttonVariants({ variant: "primary", size: "md" })} flex-1 sm:flex-initial`}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            <span>Register Member</span>
          </Link>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <Card padding="none" className="flex flex-col">
        <div
          role="tablist"
          aria-label="Member status filter"
          className="px-4 pt-1.5 border-b border-outline-variant flex items-center gap-5 overflow-x-auto"
        >
          {(
            [
              { id: "ALL", label: "All Members" },
              { id: "ACTIVE", label: "Active" },
              { id: "EXPIRING_SOON", label: "Expiring Soon" },
              { id: "DUES", label: "Dues Pending" },
              { id: "EXPIRED", label: "Expired" },
            ] as const
          ).map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(item.id)}
                className={`py-2.5 border-b-2 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
                  selected
                    ? "border-primary text-primary font-semibold"
                    : "border-transparent text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <Input
            containerClassName="flex-1 min-w-0"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Name, Phone, or ID (001)..."
            leftIcon={<Icon name="search" className="h-4 w-4" />}
          />

          <Select
            ariaLabel="Filter by gender"
            value={genderFilter}
            onValueChange={setGenderFilter}
            options={GENDER_OPTIONS}
            searchable={false}
            className="w-full sm:w-44"
          />
        </div>
      </Card>

      <DataTable
        columns={columns}
        rows={members}
        rowKey={(m) => m.id}
        loading={membersQuery.isLoading}
        emptyMessage="No members match the selected filter."
        onRowClick={(m) => router.push(`/members/${m.id}`)}
        rowClassName={(m) =>
          m.pendingBalance > 0
            ? "bg-error-container/20 hover:bg-error-container/35"
            : ""
        }
        mobileRender={(m) => {
          const waMsg =
            m.pendingBalance > 0
              ? `Assalam-o-Alaikum ${m.name}, reminder from ${session?.tenant?.name ?? "FitOps"} for pending balance of ${formatPKR(m.pendingBalance)}.`
              : `Assalam-o-Alaikum ${m.name}, reminder from ${session?.tenant?.name ?? "FitOps"} regarding your gym membership.`;
          return (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center text-[11px] font-semibold shrink-0">
                    {getInitials(m.name)}
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/members/${m.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-[13px] font-semibold text-on-surface hover:text-primary truncate block"
                    >
                      {m.name}
                    </Link>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Tag>#{formatMemberDigits(m.memberCode)}</Tag>
                      <span className="text-[12px] text-on-surface-variant tabular-nums">
                        {m.phone}
                      </span>
                    </div>
                  </div>
                </div>
                {m.pendingBalance > 0 ? (
                  <StatusPill variant="error">
                    Due: {formatPKR(m.pendingBalance)}
                  </StatusPill>
                ) : m.status === "EXPIRED" ? (
                  <StatusPill variant="error">Expired</StatusPill>
                ) : m.status === "EXPIRING_SOON" ? (
                  <StatusPill variant="warning">Expiring Soon</StatusPill>
                ) : (
                  <StatusPill variant="success">Paid in Full</StatusPill>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[12px] text-on-surface-variant">
                <span className="truncate">
                  {m.latestSubscription?.packageName ?? "No Plan"} ·{" "}
                  {m.latestSubscription
                    ? `Exp ${formatShortDate(m.latestSubscription.endDate)}`
                    : "—"}
                </span>
                <StatusPill variant={m.gender === "FEMALE" ? "warning" : "neutral"}>
                  {m.gender === "FEMALE" ? "Ladies" : "Gents"}
                </StatusPill>
              </div>

              <div
                className="flex items-center gap-2 pt-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  type="button"
                  variant={m.pendingBalance > 0 ? "primary" : "secondary"}
                  size="sm"
                  className="flex-1"
                  onClick={() =>
                    setCollectTarget({
                      id: m.id,
                      name: m.name,
                      memberCode: m.memberCode,
                      latestSubscription: m.latestSubscription
                        ? {
                            id: m.latestSubscription.id,
                            packageName: m.latestSubscription.packageName,
                            balanceDue: m.latestSubscription.balanceDue,
                            totalFee: m.latestSubscription.totalFee,
                            startDate: m.latestSubscription.startDate,
                            endDate: m.latestSubscription.endDate,
                          }
                        : null,
                    })
                  }
                >
                  Collect Fee
                </Button>
                <button
                  type="button"
                  onClick={() =>
                    setEditTarget({
                      id: m.id,
                      memberCode: m.memberCode,
                      name: m.name,
                      phone: m.phone,
                      email: m.email,
                      emergencyPhone: m.emergencyPhone,
                      gender: m.gender,
                      assignedTrainer: m.assignedTrainer,
                      status: m.status,
                      notes: m.notes,
                      hasPortalAccount: Boolean(m.userAccount),
                    })
                  }
                  title={`Edit ${m.name}`}
                  aria-label={`Edit ${m.name}`}
                  className="h-8 w-8 rounded-md border border-outline-variant bg-surface text-on-surface-variant hover:text-primary hover:border-primary/40 inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <Icon name="edit" className="h-3.5 w-3.5" />
                </button>
                <a
                  href={buildWhatsAppUrl(m.phone, waMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Send WhatsApp Reminder"
                  aria-label={`WhatsApp remind ${m.name}`}
                  className="h-8 px-2.5 rounded-md border border-success/35 bg-success-container text-on-success-container hover:bg-success hover:text-on-success inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors shrink-0"
                >
                  <Icon name="chat" className="h-3.5 w-3.5" />
                  <span>Remind</span>
                </a>
              </div>
            </div>
          );
        }}
      />

      <CollectFeeModal
        open={Boolean(collectTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setCollectTarget(null);
        }}
        member={collectTarget}
      />

      <EditMemberModal
        open={Boolean(editTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEditTarget(null);
        }}
        member={editTarget}
      />
    </>
  );
}
