"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CollectFeeModal } from "@/components/CollectFeeModal";
import { EditMemberModal } from "@/components/EditMemberModal";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { FormField, Input } from "@/components/ui/Input";
import { CardListSkeleton, SkeletonBlock } from "@/components/ui/Skeleton";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import {
  ApiError,
  apiFetch,
  buildWhatsAppUrl,
  formatDateTime,
  formatMemberDigits,
  formatPaymentMethod,
  formatPKR,
  formatShortDate,
  getInitials,
} from "@/lib/client-api";
import { queryKeys, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

interface MemberDetailResponse {
  member: {
    id: string;
    memberCode: string;
    name: string;
    phone: string;
    email: string | null;
    emergencyPhone: string | null;
    gender: "MALE" | "FEMALE";
    joiningDate: string;
    assignedTrainer: string | null;
    regFeePaid: boolean;
    regFeeAmount: number;
    status: string;
    notes: string | null;
    subscriptions: Array<{
      id: string;
      packageName: string;
      startDate: string;
      endDate: string;
      totalFee: number;
      discount: number;
      paidAmount: number;
      balanceDue: number;
      promisedDueDate: string | null;
      status: string;
    }>;
    attendances: Array<{
      id: string;
      source: string;
      status: string;
      note: string | null;
      checkedInAt: string;
    }>;
    userAccount: {
      id: string;
      email: string;
      mustChangePassword: boolean;
      isActive: boolean;
      lastLoginAt: string | null;
    } | null;
  };
  transactions: Array<{
    id: string;
    txnCode: string;
    type: string;
    amount: number;
    paymentMethod: string;
    description: string | null;
    createdAt: string;
    createdBy: { name: string; role: string };
  }>;
}

function MemberDetailInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data: session } = useAuthSession({ requireStaff: true });
  const cache = useInvalidateFitOpsCache();

  const [nowMs, setNowMs] = useState(0);
  const [activeTab, setActiveTab] = useState<"ledger" | "attendance">("ledger");
  const [modalOpen, setModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [portalEmailInput, setPortalEmailInput] = useState("");
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setNowMs(Date.now()), 0);
    return () => clearTimeout(timer);
  }, []);

  const detailQuery = useQuery({
    queryKey: queryKeys.memberDetail(id),
    queryFn: () => apiFetch<MemberDetailResponse>(`/api/members/${id}`),
    enabled: Boolean(session),
  });

  const createPortalAccountMutation = useMutation({
    mutationFn: (emailOverride?: string) =>
      apiFetch<{
        userAccount: { email: string };
        linkedExistingUser?: boolean;
        emailDelivery?: { sent: boolean } | null;
      }>(`/api/members/${id}/account`, {
        method: "POST",
        body: JSON.stringify(
          emailOverride ? { email: emailOverride } : {}
        ),
      }),
    onSuccess: (res) => {
      cache.invalidateMembers(id);
      setAccountNotice(
        res.linkedExistingUser
          ? `Linked ${res.userAccount.email} to their existing FitOps account.`
          : res.emailDelivery?.sent
            ? `Portal account created and credentials emailed to ${res.userAccount.email}.`
            : `Portal account created for ${res.userAccount.email} (email delivery skipped/not configured).`
      );
    },
  });

  const detail = detailQuery.data;
  const latestSub = detail?.member.subscriptions[0] ?? null;

  if (detailQuery.isLoading || !detail) {
    return (
      <div className="flex flex-col gap-5">
        <SkeletonBlock className="h-28 w-full rounded-lg" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 flex flex-col gap-4">
            <SkeletonBlock className="h-56 w-full rounded-lg" />
            <SkeletonBlock className="h-32 w-full rounded-lg" />
          </div>
          <div className="lg:col-span-8">
            <CardListSkeleton rows={5} />
          </div>
        </div>
      </div>
    );
  }

  const { member, transactions } = detail;
  const daysLeft =
    latestSub && nowMs > 0
      ? Math.max(
          0,
          Math.ceil(
            (new Date(latestSub.endDate).getTime() - nowMs) /
              (1000 * 60 * 60 * 24)
          )
        )
      : 0;

  const txnColumns: DataTableColumn<MemberDetailResponse["transactions"][number]>[] =
    [
      {
        key: "date",
        header: "Date",
        render: (t) => (
          <span className="text-on-surface-variant tabular-nums">
            {formatShortDate(t.createdAt)}
          </span>
        ),
      },
      {
        key: "code",
        header: "Receipt #",
        render: (t) => <Tag>#{t.txnCode}</Tag>,
      },
      {
        key: "desc",
        header: "Description",
        render: (t) => (
          <span className="font-medium text-on-surface">
            {t.description ?? t.type}
          </span>
        ),
      },
      {
        key: "method",
        header: "Method",
        render: (t) => (
          <span className="text-on-surface-variant">
            {formatPaymentMethod(t.paymentMethod)}
          </span>
        ),
      },
      {
        key: "amount",
        header: "Paid",
        align: "right",
        render: (t) => (
          <span className="font-semibold text-on-success-container tabular-nums">
            {formatPKR(t.amount)}
          </span>
        ),
      },
    ];

  const waUrl = buildWhatsAppUrl(
    member.phone,
    latestSub && latestSub.balanceDue > 0
      ? `Assalam-o-Alaikum ${member.name}, gentle reminder regarding your pending balance of ${formatPKR(latestSub.balanceDue)} at ${session?.tenant?.name ?? "FitOps"}.`
      : `Assalam-o-Alaikum ${member.name}, thank you for training at ${session?.tenant?.name ?? "FitOps"}.`
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
          <Link href="/members" className="hover:text-on-surface">
            Members
          </Link>
          <span>/</span>
          <span className="font-semibold text-on-surface tabular-nums">
            {member.name} (#{formatMemberDigits(member.memberCode)})
          </span>
        </div>
        <Link
          href="/members"
          className={buttonVariants({ variant: "secondary", size: "md" })}
        >
          Back to Directory
        </Link>
      </div>

      {/* Profile Header Card */}
      <Card
        padding="md"
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-4"
      >
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center text-[16px] font-semibold shrink-0">
            {getInitials(member.name)}
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-semibold text-on-surface">
                {member.name}
              </h2>
              <Tag>#{formatMemberDigits(member.memberCode)}</Tag>
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                title="Edit member details"
                aria-label="Edit member details"
                className="h-7 w-7 rounded-md border border-outline-variant bg-surface-subtle text-on-surface-variant hover:text-primary hover:border-primary/40 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Icon name="edit" className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[13px] text-on-surface-variant tabular-nums">
              {member.phone}
              {member.email ? ` · ${member.email}` : ""}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <StatusPill variant="neutral">
                {member.gender === "FEMALE" ? "Ladies Shift" : "Gents Shift"}
              </StatusPill>
              <StatusPill
                variant={
                  member.status === "ACTIVE"
                    ? "success"
                    : member.status === "EXPIRING_SOON"
                      ? "warning"
                      : "error"
                }
              >
                {member.status}
              </StatusPill>
              {latestSub && latestSub.balanceDue > 0 && (
                <StatusPill variant="error">
                  Due: {formatPKR(latestSub.balanceDue)}
                </StatusPill>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setEditModalOpen(true)}
          >
            <Icon name="edit" className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Button>
          <Button
            variant="primary"
            size="md"
            className="flex-1 sm:flex-initial"
            onClick={() => setModalOpen(true)}
          >
            <Icon name="payments" className="h-3.5 w-3.5" />
            <span>Collect Fee / Renew</span>
          </Button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3.5 rounded-md border border-success/35 bg-success-container text-on-success-container hover:bg-success hover:text-on-success inline-flex items-center justify-center gap-1.5 text-[13px] font-medium transition-all duration-150 active:scale-[0.99] flex-1 sm:flex-initial"
          >
            <Icon name="chat" className="h-3.5 w-3.5" />
            <span>Send Reminder</span>
          </a>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card padding="md" className="flex flex-col gap-3.5">
            <h3 className="text-[15px] font-semibold text-on-surface">
              Active Package Details
            </h3>
            {latestSub ? (
              <div className="flex flex-col gap-0.5">
                <p className="text-[14px] font-semibold text-on-surface">
                  {latestSub.packageName}
                </p>
                <p className="text-[12px] font-semibold text-on-success-container tabular-nums">
                  {daysLeft} Days Remaining
                </p>
                <p className="text-[12px] text-on-surface-variant tabular-nums">
                  {formatShortDate(latestSub.startDate)} to{" "}
                  {formatShortDate(latestSub.endDate)}
                </p>
              </div>
            ) : (
              <p className="text-[13px] text-on-surface-variant">
                No subscription recorded yet.
              </p>
            )}

            <div className="border-t border-outline-variant pt-3 flex flex-col gap-2.5 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">One-Time Reg. Fee</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {member.regFeePaid
                    ? `Paid (${formatPKR(member.regFeeAmount)})`
                    : "Not Charged"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Assigned Trainer</span>
                <span className="font-semibold text-on-surface">
                  {member.assignedTrainer ?? "Self-Workout"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Joined On</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {formatShortDate(member.joiningDate)}
                </span>
              </div>
              {member.emergencyPhone && (
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Emergency Phone</span>
                  <span className="font-semibold text-on-surface tabular-nums">
                    {member.emergencyPhone}
                  </span>
                </div>
              )}
              {member.notes && (
                <div className="pt-1 border-t border-outline-variant/60">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant block">
                    Notes
                  </span>
                  <p className="text-[12px] text-on-surface mt-0.5">{member.notes}</p>
                </div>
              )}
            </div>
          </Card>

          <Card padding="md" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-on-surface">
                Member Portal Login
              </h3>
              <StatusPill variant={member.userAccount ? "success" : "neutral"}>
                {member.userAccount ? "Account Active" : "Not Enabled"}
              </StatusPill>
            </div>
            {accountNotice && (
              <p className="rounded-md border border-success/40 bg-success-container px-2.5 py-2 text-[12px] text-on-success-container">
                {accountNotice}
              </p>
            )}
            {createPortalAccountMutation.error && (
              <p className="rounded-md border border-error/40 bg-error-container px-2.5 py-2 text-[12px] text-on-error-container">
                {createPortalAccountMutation.error instanceof ApiError
                  ? createPortalAccountMutation.error.message
                  : "Failed to create portal account."}
              </p>
            )}
            {member.userAccount ? (
              <>
                <p className="text-[13px] text-on-surface-variant">
                  {member.userAccount.email}
                </p>
                <p className="text-[12px] text-on-surface-variant tabular-nums">
                  Last Login:{" "}
                  {member.userAccount.lastLoginAt
                    ? formatDateTime(member.userAccount.lastLoginAt)
                    : "Pending first login"}
                </p>
              </>
            ) : (
              <div className="flex flex-col gap-2.5 pt-1">
                <p className="text-[12px] text-on-surface-variant">
                  {member.email
                    ? `Create portal access for ${member.email} in one click.`
                    : "Enter an email address to create portal login access."}
                </p>
                {!member.email && (
                  <FormField label="Member Email *" htmlFor="portal-email-input">
                    <Input
                      id="portal-email-input"
                      type="email"
                      value={portalEmailInput}
                      onChange={(e) => setPortalEmailInput(e.target.value)}
                      placeholder="member@email.com"
                    />
                  </FormField>
                )}
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={createPortalAccountMutation.isPending}
                  onClick={() =>
                    createPortalAccountMutation.mutate(
                      member.email ? undefined : portalEmailInput.trim()
                    )
                  }
                >
                  <Icon name="lock" className="h-3.5 w-3.5" />
                  <span>1-Click Create Portal Account</span>
                </Button>
              </div>
            )}
          </Card>
        </div>

        <Card padding="none" className="lg:col-span-8 overflow-hidden flex flex-col">
          <div
            role="tablist"
            className="px-4 pt-1.5 border-b border-outline-variant flex items-center gap-5 overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ledger"}
              onClick={() => setActiveTab("ledger")}
              className={`py-2.5 border-b-2 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
                activeTab === "ledger"
                  ? "border-primary text-primary font-semibold"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Payment Ledger ({transactions.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "attendance"}
              onClick={() => setActiveTab("attendance")}
              className={`py-2.5 border-b-2 text-[13px] font-medium whitespace-nowrap tabular-nums transition-colors duration-150 ${
                activeTab === "attendance"
                  ? "border-primary text-primary font-semibold"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Attendance ({member.attendances.length})
            </button>
          </div>

          {activeTab === "ledger" ? (
            <DataTable
              columns={txnColumns}
              rows={transactions}
              rowKey={(t) => t.id}
              emptyMessage="No payment transactions yet."
              mobileRender={(t) => (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Tag>#{t.txnCode}</Tag>
                      <span className="text-[12px] text-on-surface-variant">
                        {formatPaymentMethod(t.paymentMethod)}
                      </span>
                    </div>
                    <p className="text-[13px] font-medium text-on-surface mt-1">
                      {t.description ?? t.type}
                    </p>
                    <p className="text-[11px] text-on-surface-variant tabular-nums">
                      {formatShortDate(t.createdAt)}
                    </p>
                  </div>
                  <span className="font-semibold text-[13px] text-on-success-container tabular-nums shrink-0">
                    {formatPKR(t.amount)}
                  </span>
                </div>
              )}
            />
          ) : (
            <div className="divide-y divide-outline-variant">
              {member.attendances.length === 0 ? (
                <p className="p-5 text-[13px] text-on-surface-variant">
                  No check-ins recorded yet.
                </p>
              ) : (
                member.attendances.map((a) => (
                  <div
                    key={a.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/60 transition-colors"
                  >
                    <div>
                      <p className="text-[13px] text-on-surface tabular-nums">
                        {formatDateTime(a.checkedInAt)} · {a.source}
                      </p>
                      {a.note && (
                        <p className="text-[12px] text-on-surface-variant">
                          {a.note}
                        </p>
                      )}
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
      </div>

      <CollectFeeModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        member={{
          id: member.id,
          name: member.name,
          memberCode: member.memberCode,
          latestSubscription: latestSub
            ? {
                id: latestSub.id,
                packageName: latestSub.packageName,
                balanceDue: latestSub.balanceDue,
                totalFee: latestSub.totalFee,
                startDate: latestSub.startDate,
                endDate: latestSub.endDate,
              }
            : null,
        }}
      />

      <EditMemberModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        member={{
          id: member.id,
          memberCode: member.memberCode,
          name: member.name,
          phone: member.phone,
          email: member.email,
          emergencyPhone: member.emergencyPhone,
          gender: member.gender,
          assignedTrainer: member.assignedTrainer,
          status: member.status,
          notes: member.notes,
          hasPortalAccount: Boolean(member.userAccount),
        }}
      />
    </>
  );
}

export default function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <SkeletonBlock className="h-28 w-full rounded-lg" />
          <CardListSkeleton rows={5} />
        </div>
      }
    >
      <MemberDetailInner params={params} />
    </Suspense>
  );
}
