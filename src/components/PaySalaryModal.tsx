"use client";

import React, { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { ApiError, apiFetch, formatPKR } from "@/lib/client-api";
import { useInvalidateFitOpsCache } from "@/lib/queries";

export interface PayrollRowOption {
  employeeId: string;
  name: string;
  employeeType: string;
  baseSalary: number;
  bonus: number;
  deduction: number;
  netPayable: number;
  paidTotal: number;
  balanceDue: number;
}

const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "RAAST", label: "Raast" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "EASYPAISA", label: "EasyPaisa" },
  { value: "JAZZCASH", label: "JazzCash" },
];

const PAID_FROM_OPTIONS = [
  { value: "CASH_DRAWER", label: "Cash Drawer" },
  { value: "BANK_RAAST", label: "Bank / Raast" },
];

function PaySalaryForm({
  salaryMonth,
  payrollRows,
  initialEmployeeId,
  onClose,
  onSuccess,
}: {
  salaryMonth: string;
  payrollRows: PayrollRowOption[];
  initialEmployeeId: string | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const cache = useInvalidateFitOpsCache();

  const defaultId =
    initialEmployeeId ??
    payrollRows.find((r) => r.balanceDue > 0)?.employeeId ??
    payrollRows[0]?.employeeId ??
    "";

  const initialRow = payrollRows.find((r) => r.employeeId === defaultId);

  const [employeeId, setEmployeeId] = useState(defaultId);
  const [month, setMonth] = useState(salaryMonth);
  const [bonusInput, setBonusInput] = useState("0");
  const [deductionInput, setDeductionInput] = useState("0");
  const [paidAmountInput, setPaidAmountInput] = useState(
    initialRow
      ? String(initialRow.balanceDue > 0 ? initialRow.balanceDue : initialRow.baseSalary)
      : ""
  );
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paidFrom, setPaidFrom] = useState<"CASH_DRAWER" | "BANK_RAAST">(
    "CASH_DRAWER"
  );
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedRow = useMemo(
    () => payrollRows.find((r) => r.employeeId === employeeId) ?? null,
    [employeeId, payrollRows]
  );

  const employeeOptions = useMemo(
    () =>
      payrollRows.map((r) => ({
        value: r.employeeId,
        label: `${r.name} (${r.employeeType})`,
        hint:
          r.balanceDue > 0
            ? `Due ${formatPKR(r.balanceDue)}`
            : `Base ${formatPKR(r.baseSalary)}`,
      })),
    [payrollRows]
  );

  const bonusNum = Math.max(0, Math.round(Number(bonusInput) || 0));
  const deductionNum = Math.max(0, Math.round(Number(deductionInput) || 0));
  const paidNum = Math.max(0, Math.round(Number(paidAmountInput) || 0));

  const baseSalary = selectedRow?.baseSalary ?? 0;
  const existingBonus = selectedRow?.bonus ?? 0;
  const existingDeduction = selectedRow?.deduction ?? 0;
  const alreadyPaid = selectedRow?.paidTotal ?? 0;

  const projectedNet = Math.max(
    0,
    baseSalary + existingBonus + bonusNum - existingDeduction - deductionNum
  );
  const projectedBalanceAfter = Math.max(0, projectedNet - alreadyPaid - paidNum);

  function handleEmployeeChange(nextId: string) {
    setEmployeeId(nextId);
    const nextRow = payrollRows.find((r) => r.employeeId === nextId);
    if (nextRow) {
      const suggested =
        nextRow.balanceDue > 0 ? nextRow.balanceDue : nextRow.baseSalary;
      setPaidAmountInput(suggested > 0 ? String(suggested) : "");
    }
  }

  function handlePaidFromChange(val: string) {
    const nextPaidFrom = val === "BANK_RAAST" ? "BANK_RAAST" : "CASH_DRAWER";
    setPaidFrom(nextPaidFrom);
    if (nextPaidFrom === "BANK_RAAST" && paymentMethod === "CASH") {
      setPaymentMethod("BANK_TRANSFER");
    } else if (nextPaidFrom === "CASH_DRAWER" && paymentMethod !== "CASH") {
      setPaymentMethod("CASH");
    }
  }

  const payMutation = useMutation({
    meta: {
      pendingTitle: "Recording Salary Payment...",
      pendingMessage: "Saving payroll entry and expense transaction.",
    },
    mutationFn: () =>
      apiFetch<{
        salary: {
          txnCode: string | null;
          paidAmount: number;
          employee: { name: string };
        };
      }>("/api/employees/salaries", {
        method: "POST",
        body: JSON.stringify({
          employeeId,
          salaryMonth: month,
          paidAmount: paidNum,
          bonus: bonusNum,
          deduction: deductionNum,
          paymentMethod,
          paidFrom,
          note: note.trim() || null,
        }),
      }),
    onSuccess: (res) => {
      cache.invalidateSalaries();
      onSuccess(
        `Recorded salary payment of ${formatPKR(res.salary.paidAmount)} for ${res.salary.employee.name}${res.salary.txnCode ? ` (#${res.salary.txnCode})` : ""} in Expenses & Transactions.`
      );
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);
    if (!employeeId) {
      setValidationError("Select an employee.");
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(month)) {
      setValidationError("Select a valid salary month.");
      return;
    }
    if (paidNum <= 0) {
      setValidationError("Pay amount must be greater than Rs. 0.");
      return;
    }
    payMutation.mutate();
  }

  const errorMessage =
    validationError ??
    (payMutation.error instanceof ApiError
      ? payMutation.error.message
      : payMutation.error
        ? "Failed to record salary payment."
        : null);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <FormErrorBanner message={errorMessage} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="Employee *" htmlFor="sal-emp" className="sm:col-span-2">
          <Select
            id="sal-emp"
            value={employeeId}
            onValueChange={handleEmployeeChange}
            options={employeeOptions}
            searchable={employeeOptions.length > 5}
            className="w-full"
          />
        </FormField>

        <FormField label="Salary Month *" htmlFor="sal-month">
          <Input
            id="sal-month"
            type="month"
            required
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Pay Amount Today *" htmlFor="sal-paid">
          <Input
            id="sal-paid"
            type="number"
            min={1}
            required
            prefixSlot="Rs."
            value={paidAmountInput}
            onChange={(e) => setPaidAmountInput(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Bonus / Overtime (+)" htmlFor="sal-bonus">
          <Input
            id="sal-bonus"
            type="number"
            min={0}
            prefixSlot="Rs."
            value={bonusInput}
            onChange={(e) => setBonusInput(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Deduction / Advance (-)" htmlFor="sal-ded">
          <Input
            id="sal-ded"
            type="number"
            min={0}
            prefixSlot="Rs."
            value={deductionInput}
            onChange={(e) => setDeductionInput(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Paid From Account" htmlFor="sal-from">
          <Select
            id="sal-from"
            value={paidFrom}
            onValueChange={handlePaidFromChange}
            options={PAID_FROM_OPTIONS}
            searchable={false}
            className="w-full"
          />
        </FormField>

        <FormField label="Payment Method" htmlFor="sal-method">
          <Select
            id="sal-method"
            value={paymentMethod}
            onValueChange={setPaymentMethod}
            options={PAYMENT_METHODS}
            searchable={false}
            className="w-full"
          />
        </FormField>

        <FormField label="Note (Optional)" htmlFor="sal-note" className="sm:col-span-2">
          <Input
            id="sal-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Monthly salary or mid-month advance"
          />
        </FormField>
      </div>

      {/* Live Payroll Breakdown */}
      <div className="rounded-md border border-outline-variant bg-surface-subtle p-3.5 flex flex-col gap-1.5 text-[12px] tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-on-surface-variant">Base Monthly Salary</span>
          <span className="font-semibold text-on-surface">{formatPKR(baseSalary)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-on-surface-variant">
            Projected Net Payable (incl. Bonus/Deduction)
          </span>
          <span className="font-semibold text-on-surface">{formatPKR(projectedNet)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-on-surface-variant">Already Paid in {month}</span>
          <span className="font-semibold text-on-success-container">
            {formatPKR(alreadyPaid)}
          </span>
        </div>
        <div className="flex items-center justify-between pt-1.5 border-t border-outline-variant">
          <span className="font-semibold text-on-surface">
            Remaining Balance After This Payment
          </span>
          <span
            className={`font-semibold ${
              projectedBalanceAfter > 0
                ? "text-on-error-container"
                : "text-on-success-container"
            }`}
          >
            {formatPKR(projectedBalanceAfter)}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={payMutation.isPending}
        >
          Record Salary &amp; Transaction
        </Button>
      </div>
    </form>
  );
}

export function PaySalaryModal({
  open,
  onOpenChange,
  salaryMonth,
  payrollRows,
  initialEmployeeId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salaryMonth: string;
  payrollRows: PayrollRowOption[];
  initialEmployeeId: string | null;
  onSuccess: (msg: string) => void;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Record Employee Salary"
      description="Logs salary payout, updates monthly balance, and posts an EXPENSE transaction automatically."
      maxWidth="lg"
    >
      {payrollRows.length === 0 ? (
        <p className="text-[13px] text-on-surface-variant">
          Add at least one employee first before recording a salary payment.
        </p>
      ) : (
        <PaySalaryForm
          key={`${salaryMonth}:${initialEmployeeId ?? "any"}`}
          salaryMonth={salaryMonth}
          payrollRows={payrollRows}
          initialEmployeeId={initialEmployeeId}
          onClose={() => onOpenChange(false)}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  );
}
