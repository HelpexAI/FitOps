"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FormField, Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";
import { StatusPill, Tag } from "@/components/ui/StatusPill";
import {
  ApiError,
  apiFetch,
  formatPaymentMethod,
  formatPKR,
  formatTimeOnly,
} from "@/lib/client-api";
import { queryKeys, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

interface WalkInItem {
  id: string;
  passCode: string;
  visitorName: string;
  phone: string | null;
  gender: "MALE" | "FEMALE";
  passType: string;
  feeAmount: number;
  paymentMethod: string;
  visitedAt: string;
}

export default function WalkInsPage() {
  const { data: session } = useAuthSession({ requireStaff: true });
  const cache = useInvalidateFitOpsCache();

  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const [visitorName, setVisitorName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [passType, setPassType] = useState("Standard");
  const [feeAmount, setFeeAmount] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "RAAST" | "EASYPAISA"
  >("CASH");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDateFilter((prev) => prev || new Date().toISOString().slice(0, 10));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const params: Record<string, string> = {};
  if (dateFilter) params.date = dateFilter;
  if (search.trim()) params.search = search.trim();
  const qs = new URLSearchParams(params).toString();

  const walkInsQuery = useQuery({
    queryKey: queryKeys.walkInsList(params),
    queryFn: () =>
      apiFetch<{
        walkIns: WalkInItem[];
        summary: { count: number; totalCollected: number };
      }>(`/api/walk-ins${qs ? `?${qs}` : ""}`),
    enabled: Boolean(session),
  });

  const createWalkInMutation = useMutation({
    meta: {
      pendingTitle: "Logging Walk-In...",
      pendingMessage: "Issuing day-pass and recording payment.",
    },
    mutationFn: () =>
      apiFetch("/api/walk-ins", {
        method: "POST",
        body: JSON.stringify({
          visitorName,
          phone: phone.trim() || null,
          gender,
          passType,
          feeAmount: Number(feeAmount),
          paymentMethod,
        }),
      }),
    onSuccess: () => {
      setVisitorName("");
      setPhone("");
      setFeeAmount("");
      setValidationError(null);
      cache.invalidateWalkIns();
    },
  });

  const walkIns = walkInsQuery.data?.walkIns ?? [];
  const summary = walkInsQuery.data?.summary ?? { count: 0, totalCollected: 0 };

  const errorMessage =
    validationError ??
    (createWalkInMutation.error instanceof ApiError
      ? createWalkInMutation.error.message
      : createWalkInMutation.error
        ? "Failed to log walk-in entry."
        : null);

  const columns: DataTableColumn<WalkInItem>[] = [
    {
      key: "code",
      header: "Pass #",
      render: (w) => <Tag>#{w.passCode}</Tag>,
    },
    {
      key: "visitor",
      header: "Visitor",
      render: (w) => (
        <div>
          <span className="text-[13px] font-semibold text-on-surface block">
            {w.visitorName}
          </span>
          {w.phone && (
            <span className="text-[12px] text-on-surface-variant tabular-nums">
              {w.phone}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "gender",
      header: "Shift",
      render: (w) => (
        <StatusPill variant={w.gender === "FEMALE" ? "warning" : "neutral"}>
          {w.gender === "FEMALE" ? "Ladies" : "Gents"}
        </StatusPill>
      ),
    },
    {
      key: "time",
      header: "Time",
      align: "right",
      render: (w) => (
        <span className="text-on-surface-variant tabular-nums">
          {formatTimeOnly(w.visitedAt)}
        </span>
      ),
    },
    {
      key: "fee",
      header: "Fee & Mode",
      align: "right",
      render: (w) => (
        <span className="tabular-nums font-medium">
          {formatPKR(w.feeAmount)}{" "}
          <span className="text-on-surface-variant font-normal">
            ({formatPaymentMethod(w.paymentMethod)})
          </span>
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (w) => {
        const p = new URLSearchParams({
          name: w.visitorName,
          gender: w.gender,
        });
        if (w.phone) p.set("phone", w.phone);
        return (
          <Link
            href={`/members/new?${p.toString()}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Convert to Member
          </Link>
        );
      },
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-on-surface-variant">
          Instant day-pass desk synced with branch cash ledger
        </span>
        <div className="flex items-center gap-2">
          <StatusPill variant="neutral">Passes: {summary.count}</StatusPill>
          <StatusPill variant="success">
            Collected: {formatPKR(summary.totalCollected)}
          </StatusPill>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
        <Card padding="md" className="flex flex-col gap-4">
          <div className="pb-3 border-b border-outline-variant">
            <h2 className="text-[15px] font-semibold text-on-surface">
              Issue Quick Day-Pass
            </h2>
          </div>

          {errorMessage && (
            <div className="rounded-md border border-error/40 bg-error-container px-3 py-2 text-[12px] text-on-error-container">
              {errorMessage}
            </div>
          )}

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!visitorName.trim()) {
                setValidationError("Visitor full name is required.");
                return;
              }
              const parsedFee = Number(feeAmount);
              if (!feeAmount.trim() || !Number.isFinite(parsedFee) || parsedFee < 0) {
                setValidationError("Enter the day-pass fee amount.");
                return;
              }
              setValidationError(null);
              createWalkInMutation.mutate();
            }}
            className="flex flex-col gap-3.5"
          >
            <FormField label="Visitor Full Name *" htmlFor="w-name">
              <Input
                id="w-name"
                type="text"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="e.g., Hamza Sheikh"
              />
            </FormField>

            <FormField label="Phone Number (Optional)" htmlFor="w-phone">
              <Input
                id="w-phone"
                type="tel"
                prefixSlot="+92"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="300-9876543"
                className="tabular-nums"
              />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-on-surface">
                Gender / Shift *
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender("MALE")}
                  className={`h-9 px-3 rounded-md border text-[13px] font-medium transition-colors duration-150 ${
                    gender === "MALE"
                      ? "border-primary bg-primary-container text-primary font-semibold"
                      : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-subtle"
                  }`}
                >
                  Male (Gents)
                </button>
                <button
                  type="button"
                  onClick={() => setGender("FEMALE")}
                  className={`h-9 px-3 rounded-md border text-[13px] font-medium transition-colors duration-150 ${
                    gender === "FEMALE"
                      ? "border-primary bg-primary-container text-primary font-semibold"
                      : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-subtle"
                  }`}
                >
                  Female (Ladies)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-on-surface">
                Pass Type &amp; Fee *
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Standard — Rs. 500", type: "Standard", fee: "500" },
                  {
                    label: "Cardio + Gym — Rs. 700",
                    type: "Cardio + Gym",
                    fee: "700",
                  },
                ].map((chip) => (
                  <button
                    key={chip.type}
                    type="button"
                    onClick={() => {
                      setPassType(chip.type);
                      setFeeAmount(chip.fee);
                    }}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold tabular-nums transition-colors duration-150 ${
                      passType === chip.type && feeAmount === chip.fee
                        ? "border-primary bg-primary-container text-primary"
                        : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-subtle"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              <Input
                type="number"
                min="0"
                step="50"
                prefixSlot="Rs."
                value={feeAmount}
                onChange={(e) => {
                  setValidationError(null);
                  setFeeAmount(e.target.value);
                }}
                placeholder="Enter amount"
                className="tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-on-surface">
                Payment Mode *
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(["CASH", "RAAST", "EASYPAISA"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`h-9 px-2 rounded-md border text-[12px] font-medium transition-colors duration-150 ${
                      paymentMethod === m
                        ? "border-primary bg-primary-container text-primary font-semibold"
                        : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-subtle"
                    }`}
                  >
                    {formatPaymentMethod(m)}
                  </button>
                ))}
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={createWalkInMutation.isPending}
              className="w-full tabular-nums"
            >
              {createWalkInMutation.isPending
                ? "Logging Pass..."
                : `Issue Pass (${formatPKR(Number(feeAmount) || 0)})`}
            </Button>
          </form>
        </Card>

        <section className="flex flex-col gap-3">
          <Card padding="kpi" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="text-[15px] font-semibold text-on-surface">
              Walk-In Log
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                inputSize="sm"
                containerClassName="w-full sm:w-48"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter name or pass #..."
                leftIcon={<Icon name="search" className="h-3.5 w-3.5" />}
              />
              <Input
                inputSize="sm"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                containerClassName="flex-1 sm:flex-initial"
                className="tabular-nums"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDateFilter("")}
              >
                All Dates
              </Button>
            </div>
          </Card>

          <DataTable
            columns={columns}
            rows={walkIns}
            rowKey={(w) => w.id}
            loading={walkInsQuery.isLoading}
            emptyMessage="No walk-in visitors recorded for this selection."
            mobileRender={(w) => {
              const p = new URLSearchParams({
                name: w.visitorName,
                gender: w.gender,
              });
              if (w.phone) p.set("phone", w.phone);
              return (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Tag>#{w.passCode}</Tag>
                        <span className="text-[13px] font-semibold text-on-surface truncate">
                          {w.visitorName}
                        </span>
                      </div>
                      <p className="text-[12px] text-on-surface-variant tabular-nums mt-0.5">
                        {w.phone ? `${w.phone} · ` : ""}
                        {formatTimeOnly(w.visitedAt)} · {formatPaymentMethod(w.paymentMethod)}
                      </p>
                    </div>
                    <span className="text-[13px] font-semibold text-on-surface tabular-nums shrink-0">
                      {formatPKR(w.feeAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill variant={w.gender === "FEMALE" ? "warning" : "neutral"}>
                      {w.gender === "FEMALE" ? "Ladies" : "Gents"}
                    </StatusPill>
                    <Link
                      href={`/members/new?${p.toString()}`}
                      className={buttonVariants({ variant: "secondary", size: "sm" })}
                    >
                      Convert to Member
                    </Link>
                  </div>
                </div>
              );
            }}
          />
        </section>
      </div>
    </>
  );
}
