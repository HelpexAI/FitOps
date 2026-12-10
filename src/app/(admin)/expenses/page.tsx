"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card, KpiCard } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { KpiGridSkeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { ApiError, apiFetch, formatDateTime, formatPKR } from "@/lib/client-api";
import { queryKeys, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

interface ExpenseRow {
  id: string;
  category: string;
  description: string;
  vendorName: string | null;
  amount: number;
  paidFrom: "CASH_DRAWER" | "BANK_RAAST";
  expenseDate: string;
  loggedBy: { name: string; role: string };
}

interface ExpensesResponse {
  expenses: ExpenseRow[];
  summary: {
    totalAmount: number;
    count: number;
    byCategory: Array<{ category: string; amount: number; count: number }>;
  };
}

const CATEGORIES = [
  { value: "FOOD_REFRESHMENTS", label: "Food & Refreshments" },
  { value: "UTILITY_BILLS", label: "Utility Bills" },
  { value: "FUEL_GENERATOR", label: "Fuel & Generator" },
  { value: "EQUIPMENT", label: "Equipment" },
  { value: "MAINTENANCE", label: "Maintenance" },
  { value: "SALARIES", label: "Staff Salaries" },
  { value: "RENT", label: "Rent" },
  { value: "OTHER", label: "Other" },
];

const PAID_FROM_OPTIONS = [
  { value: "CASH_DRAWER", label: "Cash Drawer" },
  { value: "BANK_RAAST", label: "Bank / Raast" },
];

export default function ExpensesPage() {
  const { data: session } = useAuthSession({ requireStaff: true });
  const cache = useInvalidateFitOpsCache();

  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [monthFilter, setMonthFilter] = useState("");

  const [category, setCategory] = useState<string>("FOOD_REFRESHMENTS");
  const [description, setDescription] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [amount, setAmount] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [paidFrom, setPaidFrom] = useState<"CASH_DRAWER" | "BANK_RAAST">(
    "CASH_DRAWER"
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setMonthFilter((prev) => prev || new Date().toISOString().slice(0, 7));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const params: Record<string, string> = {};
  if (monthFilter) params.month = monthFilter;
  if (categoryFilter !== "ALL") params.category = categoryFilter;
  const qs = new URLSearchParams(params).toString();

  const expensesQuery = useQuery({
    queryKey: queryKeys.expensesList(params),
    queryFn: () =>
      apiFetch<ExpensesResponse>(`/api/expenses${qs ? `?${qs}` : ""}`),
    enabled: Boolean(session),
  });

  const createExpenseMutation = useMutation({
    meta: {
      pendingTitle: "Logging Expense...",
      pendingMessage: "Recording expense entry in the ledger.",
    },
    mutationFn: () =>
      apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          category,
          description,
          vendorName: vendorName.trim() || null,
          amount: Number(amount) || 0,
          paidFrom,
        }),
      }),
    onSuccess: () => {
      setDescription("");
      setVendorName("");
      setAmount("");
      setValidationError(null);
      cache.invalidateExpenses();
    },
  });

  const data = expensesQuery.data;
  const byCatMap = new Map(
    (data?.summary.byCategory ?? []).map((c) => [c.category, c.amount])
  );
  const billsAndFuel =
    (byCatMap.get("UTILITY_BILLS") ?? 0) +
    (byCatMap.get("FUEL_GENERATOR") ?? 0);
  const equipmentAndMaint =
    (byCatMap.get("EQUIPMENT") ?? 0) + (byCatMap.get("MAINTENANCE") ?? 0);
  const foodAmount = byCatMap.get("FOOD_REFRESHMENTS") ?? 0;

  const errorMessage =
    validationError ??
    (createExpenseMutation.error instanceof ApiError
      ? createExpenseMutation.error.message
      : createExpenseMutation.error
        ? "Failed to log expense."
        : null);

  const columns: DataTableColumn<ExpenseRow>[] = [
    {
      key: "date",
      header: "Date & Time",
      render: (e) => (
        <span className="text-on-surface-variant tabular-nums">
          {formatDateTime(e.expenseDate)}
        </span>
      ),
    },
    {
      key: "cat",
      header: "Category",
      render: (e) => (
        <StatusPill variant="neutral">
          {CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category}
        </StatusPill>
      ),
    },
    {
      key: "desc",
      header: "Description",
      render: (e) => (
        <div>
          <span className="font-medium text-on-surface block">
            {e.description}
          </span>
          {e.vendorName && (
            <span className="text-[12px] text-on-surface-variant">
              {e.vendorName}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "paidFrom",
      header: "Paid From",
      render: (e) => (
        <span className="text-on-surface-variant">
          {e.paidFrom === "CASH_DRAWER" ? "Cash Drawer" : "Bank / Raast"}
        </span>
      ),
    },
    {
      key: "loggedBy",
      header: "Logged By",
      render: (e) => (
        <span className="text-on-surface-variant">{e.loggedBy.name}</span>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (e) => (
        <span className="font-semibold text-on-error-container tabular-nums">
          - {formatPKR(e.amount)}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <span className="text-[13px] text-on-surface-variant">
          Filter branch expenses by month or category
        </span>
        <Input
          inputSize="md"
          type="month"
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          aria-label="Filter month"
          containerClassName="w-full sm:w-44"
          className="tabular-nums"
        />
      </div>

      {expensesQuery.isLoading ? (
        <KpiGridSkeleton count={4} />
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            label="Total Month Expenses"
            value={formatPKR(data?.summary.totalAmount ?? 0)}
            icon={<Icon name="receipt" className="h-4 w-4 text-primary" />}
            subtext={`${data?.summary.count ?? 0} entries`}
          />
          <KpiCard
            label="Utility Bills & Fuel"
            value={formatPKR(billsAndFuel)}
            icon={<Icon name="warning" className="h-4 w-4 text-on-warning-container" />}
            subtext="Electricity & Diesel"
          />
          <KpiCard
            label="Equipment & Maintenance"
            value={formatPKR(equipmentAndMaint)}
            icon={<Icon name="settings" className="h-4 w-4 text-primary" />}
            subtext="Spares & Repairs"
          />
          <KpiCard
            label="Food, Water & Supplies"
            value={formatPKR(foodAmount)}
            icon={<Icon name="wallet" className="h-4 w-4 text-primary" />}
            subtext="Daily Petty Cash"
          />
        </section>
      )}

      <Card padding="md" className="flex flex-col gap-3">
        <p className="text-[13px] font-semibold text-on-surface">
          Quick Petty-Cash Expense Entry
        </p>
        {errorMessage && (
          <div className="rounded-md border border-error/40 bg-error-container px-3 py-2 text-[12px] text-on-error-container">
            {errorMessage}
          </div>
        )}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!description.trim()) {
              setValidationError("Expense description is required.");
              return;
            }
            const parsedAmt = Number(amount);
            if (!amount.trim() || !Number.isFinite(parsedAmt) || parsedAmt <= 0) {
              setValidationError("Enter an expense amount greater than 0.");
              return;
            }
            setValidationError(null);
            createExpenseMutation.mutate();
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
        >
          <div className="md:col-span-3">
            <Select
              ariaLabel="Expense category"
              value={category}
              onValueChange={setCategory}
              options={CATEGORIES}
              searchable
              className="w-full"
            />
          </div>
          <div className="md:col-span-3">
            <Input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., 20L Mineral Water + Tea"
            />
          </div>
          <div className="md:col-span-2">
            <Input
              type="text"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Vendor (Optional)"
            />
          </div>
          <div className="md:col-span-2">
            <Input
              type="number"
              min="1"
              required
              prefixSlot="Rs."
              value={amount}
              onChange={(e) => {
                setValidationError(null);
                setAmount(e.target.value);
              }}
              aria-label="Amount"
              placeholder="Amount"
              className="tabular-nums"
            />
          </div>
          <div className="md:col-span-1">
            <Select
              ariaLabel="Paid From"
              value={paidFrom}
              onValueChange={(v) =>
                setPaidFrom(v as "CASH_DRAWER" | "BANK_RAAST")
              }
              options={PAID_FROM_OPTIONS}
              searchable={false}
              className="w-full"
            />
          </div>
          <div className="md:col-span-1">
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={createExpenseMutation.isPending}
              className="w-full"
            >
              Add
            </Button>
          </div>
        </form>
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter("ALL")}
            className={`px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ${
              categoryFilter === "ALL"
                ? "bg-primary-container text-primary border border-primary/25 font-semibold"
                : "bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface"
            }`}
          >
            All Expenses
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategoryFilter(c.value)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ${
                categoryFilter === c.value
                  ? "bg-primary-container text-primary border border-primary/25 font-semibold"
                  : "bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <DataTable
          columns={columns}
          rows={data?.expenses ?? []}
          rowKey={(e) => e.id}
          loading={expensesQuery.isLoading}
          emptyMessage="No expenses logged for this filter."
          mobileRender={(e) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-on-surface truncate">
                  {e.description}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <StatusPill variant="neutral">
                    {CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category}
                  </StatusPill>
                  <span className="text-[11px] text-on-surface-variant tabular-nums">
                    {formatDateTime(e.expenseDate)}
                  </span>
                </div>
                <p className="text-[11px] text-on-surface-variant mt-1">
                  {e.paidFrom === "CASH_DRAWER" ? "Cash Drawer" : "Bank / Raast"} · {e.loggedBy.name}
                </p>
              </div>
              <span className="text-[13px] font-semibold text-on-error-container tabular-nums shrink-0">
                - {formatPKR(e.amount)}
              </span>
            </div>
          )}
        />
      </section>
    </>
  );
}
