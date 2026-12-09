"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card, KpiCard } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { KpiGridSkeleton, SkeletonBlock } from "@/components/ui/Skeleton";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import {
  ApiError,
  apiFetch,
  formatDateTime,
  formatPaymentMethod,
  formatPKR,
} from "@/lib/client-api";
import { queryKeys } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

interface ReportTransaction {
  id: string;
  txnCode: string;
  type: "SUBSCRIPTION" | "REGISTRATION" | "WALKIN" | "EXPENSE";
  amount: number;
  paymentMethod: string;
  description: string | null;
  createdAt: string;
  createdBy: { name: string; role: string };
}

interface MonthlyReportResponse {
  summary: {
    grossIncome: number;
    totalExpenses: number;
    netProfit: number;
    netMarginPercent: number;
    incomeBreakdown: {
      subscription: number;
      registration: number;
      walkIn: number;
    };
    paymentMethodSplit: {
      grouped: {
        cash: { amount: number; percent: number };
        raastAndBank: { amount: number; percent: number };
        easyPaisaAndJazzCash: { amount: number; percent: number };
      };
    };
  };
  transactions: ReportTransaction[];
}

const METHOD_OPTIONS = [
  { value: "ALL", label: "All Methods" },
  { value: "CASH", label: "Cash" },
  { value: "RAAST", label: "Raast" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "EASYPAISA", label: "EasyPaisa" },
  { value: "JAZZCASH", label: "JazzCash" },
];

export default function ReportsPage() {
  const { data: session } = useAuthSession({ requireStaff: true });

  const [month, setMonth] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "INCOME" | "EXPENSE">(
    "ALL"
  );
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setMonth((prev) => prev || new Date().toISOString().slice(0, 7));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const params: Record<string, string> = {};
  if (month) params.month = month;
  if (typeFilter !== "ALL") params.type = typeFilter;
  if (methodFilter !== "ALL") params.paymentMethod = methodFilter;
  const qs = new URLSearchParams(params).toString();

  const reportQuery = useQuery<MonthlyReportResponse, ApiError>({
    queryKey: queryKeys.reportsMonthly(params),
    queryFn: () =>
      apiFetch<MonthlyReportResponse>(
        `/api/reports/monthly${qs ? `?${qs}` : ""}`
      ),
    enabled: Boolean(session),
    retry: false,
  });

  const report = reportQuery.data;

  function exportCsv() {
    if (!report) return;
    const headers = [
      "Txn Code",
      "Date",
      "Type",
      "Description",
      "Mode",
      "Logged By",
      "Amount",
    ];
    const rows = report.transactions.map((t) =>
      [
        t.txnCode,
        formatDateTime(t.createdAt),
        t.type,
        `"${(t.description ?? "").replace(/"/g, '""')}"`,
        t.paymentMethod,
        `"${t.createdBy.name}"`,
        t.type === "EXPENSE" ? -t.amount : t.amount,
      ].join(",")
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fitops-ledger-${month || "current"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleTxns = (report?.transactions ?? []).filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.txnCode.toLowerCase().includes(q) ||
      (t.description ?? "").toLowerCase().includes(q) ||
      t.createdBy.name.toLowerCase().includes(q)
    );
  });

  const columns: DataTableColumn<ReportTransaction>[] = [
    {
      key: "txn",
      header: "Txn ID & Date",
      render: (t) => (
        <div className="flex items-center gap-2">
          <Tag>#{t.txnCode}</Tag>
          <span className="text-[12px] text-on-surface-variant tabular-nums">
            {formatDateTime(t.createdAt)}
          </span>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (t) => (
        <StatusPill variant={t.type === "EXPENSE" ? "error" : "success"}>
          {t.type}
        </StatusPill>
      ),
    },
    {
      key: "desc",
      header: "Member / Party",
      render: (t) => (
        <span className="font-medium text-on-surface">{t.description ?? "—"}</span>
      ),
    },
    {
      key: "mode",
      header: "Mode",
      render: (t) => (
        <span className="text-on-surface-variant">
          {formatPaymentMethod(t.paymentMethod)}
        </span>
      ),
    },
    {
      key: "by",
      header: "Logged By",
      render: (t) => (
        <span className="text-on-surface-variant">{t.createdBy.name}</span>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (t) => (
        <span
          className={`font-semibold tabular-nums ${
            t.type === "EXPENSE"
              ? "text-on-error-container"
              : "text-on-success-container"
          }`}
        >
          {t.type === "EXPENSE"
            ? `- ${formatPKR(t.amount)}`
            : `+ ${formatPKR(t.amount)}`}
        </span>
      ),
    },
  ];

  const grouped = report?.summary.paymentMethodSplit.grouped;

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <span className="text-[13px] text-on-surface-variant">
          Append-only ledger &amp; monthly net profit breakdown
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Report month"
            containerClassName="w-full sm:w-40"
            className="tabular-nums"
          />
          <Button
            variant="secondary"
            size="md"
            onClick={exportCsv}
            disabled={!report}
            className="flex-1 sm:flex-initial"
          >
            <Icon name="download" className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => window.print()}
            className="flex-1 sm:flex-initial"
          >
            <Icon name="print" className="h-3.5 w-3.5" />
            <span>Print Report</span>
          </Button>
        </div>
      </div>

      {reportQuery.error ? (
        <div className="rounded-lg border border-error/40 bg-error-container p-5 text-[13px] text-on-error-container">
          {reportQuery.error.message}
        </div>
      ) : (
        <>
          {reportQuery.isLoading ? (
            <KpiGridSkeleton count={3} />
          ) : (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <KpiCard
                label="Gross Income (Money In)"
                value={formatPKR(report?.summary.grossIncome ?? 0)}
                valueClassName="text-on-success-container"
                icon={<Icon name="payments" className="h-4 w-4 text-success" />}
                subtext={`Sub: ${formatPKR(report?.summary.incomeBreakdown.subscription ?? 0)} · Reg: ${formatPKR(report?.summary.incomeBreakdown.registration ?? 0)} · Walk-In: ${formatPKR(report?.summary.incomeBreakdown.walkIn ?? 0)}`}
              />

              <KpiCard
                label="Total Expenses (Money Out)"
                value={formatPKR(report?.summary.totalExpenses ?? 0)}
                valueClassName="text-on-error-container"
                icon={<Icon name="receipt" className="h-4 w-4 text-error" />}
                subtext={`Approved branch expenses for ${month || "current month"}`}
              />

              <Card
                padding="kpi"
                className="border-success/50 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Net Monthly Profit
                  </span>
                  <StatusPill
                    variant={
                      (report?.summary.netProfit ?? 0) >= 0 ? "success" : "error"
                    }
                    symbol={(report?.summary.netProfit ?? 0) >= 0 ? "▲" : "▼"}
                  >
                    {report?.summary.netMarginPercent ?? 0}% Margin
                  </StatusPill>
                </div>
                <span className="text-[24px] leading-[30px] font-semibold tracking-tight text-on-surface tabular-nums">
                  {formatPKR(report?.summary.netProfit ?? 0)}
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  Monthly Closing P&amp;L ({month || "current"})
                </span>
              </Card>
            </section>
          )}

          {reportQuery.isLoading ? (
            <SkeletonBlock className="h-16 w-full rounded-lg" />
          ) : (
            grouped && (
              <Card padding="kpi" className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[13px] font-semibold text-on-surface">
                    Collection by Payment Method
                  </h2>
                  <div className="flex flex-wrap items-center gap-4 text-[12px] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-primary" />
                      Cash: {formatPKR(grouped.cash.amount)} ({grouped.cash.percent}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-success" />
                      Raast / Bank: {formatPKR(grouped.raastAndBank.amount)} (
                      {grouped.raastAndBank.percent}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-warning" />
                      EasyPaisa / JazzCash:{" "}
                      {formatPKR(grouped.easyPaisaAndJazzCash.amount)} (
                      {grouped.easyPaisaAndJazzCash.percent}%)
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 bg-surface-subtle rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${grouped.cash.percent}%` }}
                  />
                  <div
                    className="h-full bg-success"
                    style={{ width: `${grouped.raastAndBank.percent}%` }}
                  />
                  <div
                    className="h-full bg-warning"
                    style={{ width: `${grouped.easyPaisaAndJazzCash.percent}%` }}
                  />
                </div>
              </Card>
            )
          )}

          <section className="flex flex-col gap-3">
            <Card
              padding="kpi"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "ALL", label: "All Transactions" },
                    { id: "INCOME", label: "Income Only (+)" },
                    { id: "EXPENSE", label: "Expenses Only (-)" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTypeFilter(t.id)}
                    className={`h-8 px-3 rounded-md text-[12px] font-medium transition-colors duration-150 ${
                      typeFilter === t.id
                        ? "bg-primary-container text-primary border border-primary/25 font-semibold"
                        : "bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
                <Select
                  size="sm"
                  ariaLabel="Filter payment method"
                  value={methodFilter}
                  onValueChange={setMethodFilter}
                  options={METHOD_OPTIONS}
                  searchable
                  className="w-full sm:w-40"
                />
                <Input
                  inputSize="sm"
                  containerClassName="w-full sm:w-56"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Txn #, Member, Party..."
                  leftIcon={<Icon name="search" className="h-3.5 w-3.5" />}
                />
              </div>
            </Card>

            <DataTable
              columns={columns}
              rows={visibleTxns}
              rowKey={(t) => t.id}
              loading={reportQuery.isLoading}
              emptyMessage="No transactions found for the selected period."
              mobileRender={(t) => (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag>#{t.txnCode}</Tag>
                      <StatusPill variant={t.type === "EXPENSE" ? "error" : "success"}>
                        {t.type}
                      </StatusPill>
                    </div>
                    <p className="text-[13px] font-medium text-on-surface mt-1">
                      {t.description ?? "—"}
                    </p>
                    <p className="text-[11px] text-on-surface-variant tabular-nums">
                      {formatDateTime(t.createdAt)} · {formatPaymentMethod(t.paymentMethod)}
                    </p>
                  </div>
                  <span
                    className={`text-[13px] font-semibold tabular-nums shrink-0 ${
                      t.type === "EXPENSE"
                        ? "text-on-error-container"
                        : "text-on-success-container"
                    }`}
                  >
                    {t.type === "EXPENSE"
                      ? `- ${formatPKR(t.amount)}`
                      : `+ ${formatPKR(t.amount)}`}
                  </span>
                </div>
              )}
            />
          </section>
        </>
      )}
    </>
  );
}
