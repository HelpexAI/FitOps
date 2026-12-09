"use client";

import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ApiError, apiFetch, formatMemberDigits, formatPKR } from "@/lib/client-api";
import { useInvalidateFitOpsCache } from "@/lib/queries";

export interface CollectFeeMemberTarget {
  id: string;
  name: string;
  memberCode: string;
  latestSubscription: {
    id: string;
    packageName: string;
    balanceDue: number;
  } | null;
}

export function CollectFeeModal({
  open,
  onOpenChange,
  member,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: CollectFeeMemberTarget | null;
}) {
  const cache = useInvalidateFitOpsCache();
  const latestSub = member?.latestSubscription ?? null;

  const [modeInput, setModeInput] = useState<"COLLECT_DUES" | "RENEW" | null>(null);
  const [amountInput, setAmountInput] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState("Monthly Strength + Cardio");
  const [pkgFee, setPkgFee] = useState("4500");
  const [pkgDays, setPkgDays] = useState("30");
  const [payMethod, setPayMethod] = useState<"CASH" | "RAAST" | "EASYPAISA">("CASH");

  const defaultMode: "COLLECT_DUES" | "RENEW" =
    latestSub && latestSub.balanceDue > 0 ? "COLLECT_DUES" : "RENEW";
  const mode = modeInput ?? defaultMode;
  const amount =
    amountInput ??
    (mode === "COLLECT_DUES"
      ? String(latestSub?.balanceDue ?? 0)
      : pkgFee);

  const paymentMutation = useMutation({
    mutationFn: () => {
      if (!member) throw new Error("No member selected");
      if (mode === "COLLECT_DUES") {
        return apiFetch(`/api/members/${member.id}/payments`, {
          method: "POST",
          body: JSON.stringify({
            mode: "COLLECT_DUES",
            subscriptionId: latestSub?.id,
            amount: Number(amount) || 0,
            paymentMethod: payMethod,
          }),
        });
      }
      return apiFetch(`/api/members/${member.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          mode: "RENEW",
          packageName: pkgName,
          durationDays: Number(pkgDays) || 30,
          totalFee: Number(pkgFee) || 0,
          discount: 0,
          paidAmount: Number(amount) || 0,
          paymentMethod: payMethod,
        }),
      });
    },
    onSuccess: () => {
      if (member) {
        cache.invalidateMembers(member.id);
        cache.invalidateAttendance();
      }
      onOpenChange(false);
      setAmountInput(null);
      setModeInput(null);
    },
  });

  const modalError =
    paymentMutation.error instanceof ApiError
      ? paymentMutation.error.message
      : paymentMutation.error
        ? "Payment failed. Please verify inputs."
        : null;

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setModeInput(null);
      setAmountInput(null);
      paymentMutation.reset();
    }
    onOpenChange(nextOpen);
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={member ? `Collect Fee — ${member.name}` : "Collect Fee"}
      description={
        member
          ? `Member #${formatMemberDigits(member.memberCode)} · Clear pending dues or renew next package`
          : undefined
      }
      maxWidth="lg"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          paymentMutation.mutate();
        }}
        className="flex flex-col gap-4"
      >
        <div className="bg-surface-subtle p-1 rounded-md border border-outline-variant grid grid-cols-2 gap-1">
          <button
            type="button"
            disabled={!latestSub || latestSub.balanceDue === 0}
            onClick={() => {
              setModeInput("COLLECT_DUES");
              setAmountInput(String(latestSub?.balanceDue ?? 0));
            }}
            className={`h-8 px-2 rounded text-[12px] font-medium tabular-nums disabled:opacity-40 transition-colors ${
              mode === "COLLECT_DUES"
                ? "bg-surface text-on-surface border border-outline-variant font-semibold"
                : "text-on-surface-variant border border-transparent"
            }`}
          >
            Clear Pending ({formatPKR(latestSub?.balanceDue ?? 0)})
          </button>
          <button
            type="button"
            onClick={() => {
              setModeInput("RENEW");
              setAmountInput(pkgFee);
            }}
            className={`h-8 px-2 rounded text-[12px] font-medium transition-colors ${
              mode === "RENEW"
                ? "bg-surface text-on-surface border border-outline-variant font-semibold"
                : "text-on-surface-variant border border-transparent"
            }`}
          >
            Renew Next Month Package
          </button>
        </div>

        {modalError && (
          <div className="rounded-md border border-error/40 bg-error-container px-3 py-2 text-[12px] text-on-error-container">
            {modalError}
          </div>
        )}

        {mode === "RENEW" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Package Name" className="sm:col-span-2">
              <Input
                type="text"
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
              />
            </FormField>
            <FormField label="Fee">
              <Input
                type="number"
                min="0"
                prefixSlot="Rs."
                value={pkgFee}
                onChange={(e) => {
                  setPkgFee(e.target.value);
                  setAmountInput(e.target.value);
                }}
                className="tabular-nums"
              />
            </FormField>
            <FormField label="Duration (Days)">
              <Input
                type="number"
                min="1"
                value={pkgDays}
                onChange={(e) => setPkgDays(e.target.value)}
                className="tabular-nums"
              />
            </FormField>
          </div>
        )}

        <FormField label="Amount Paying Now *" htmlFor="collect-modal-amt">
          <Input
            id="collect-modal-amt"
            type="number"
            min="0"
            required
            prefixSlot="Rs."
            value={amount}
            onChange={(e) => setAmountInput(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-on-surface">
            Payment Method *
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "CASH", label: "Cash" },
                { value: "RAAST", label: "Raast / Bank" },
                { value: "EASYPAISA", label: "EasyPaisa" },
              ] as const
            ).map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setPayMethod(m.value)}
                className={`h-9 px-2 rounded-md border text-[12px] font-medium transition-colors ${
                  payMethod === m.value
                    ? "border-primary bg-primary-container text-primary font-semibold"
                    : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-subtle"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <footer className="pt-3 border-t border-outline-variant flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={paymentMutation.isPending}
          >
            {paymentMutation.isPending ? "Recording..." : "Confirm Payment"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
