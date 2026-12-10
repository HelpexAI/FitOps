"use client";

import React, { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { ApiError, apiFetch, formatMemberDigits, formatPKR } from "@/lib/client-api";
import { resolveBranchPackages, type GymPackage } from "@/lib/packages";
import { useBranchSettingsQuery, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

export interface CollectFeeMemberTarget {
  id: string;
  name: string;
  memberCode: string;
  latestSubscription: {
    id: string;
    packageName: string;
    balanceDue: number;
    totalFee?: number;
    startDate?: string;
    endDate?: string;
  } | null;
}

function inferSubscriptionDays(startDate?: string, endDate?: string): number {
  if (!startDate || !endDate) return 30;
  const startMs = new Date(startDate).getTime();
  const endMs = new Date(endDate).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return 30;
  return Math.max(1, Math.round((endMs - startMs) / 86_400_000));
}

function CollectFeeForm({
  member,
  packages,
  onClose,
}: {
  member: CollectFeeMemberTarget;
  packages: GymPackage[];
  onClose: () => void;
}) {
  const cache = useInvalidateFitOpsCache();
  const latestSub = member.latestSubscription;
  const existingName = latestSub?.packageName?.trim() ?? "";

  const matchedPkg = useMemo(
    () =>
      existingName
        ? packages.find(
            (p) => p.name.toLowerCase() === existingName.toLowerCase()
          ) ?? null
        : null,
    [existingName, packages]
  );

  const existingDays = inferSubscriptionDays(
    latestSub?.startDate,
    latestSub?.endDate
  );
  const hasExistingFee = typeof latestSub?.totalFee === "number";
  const existingFee = latestSub?.totalFee ?? matchedPkg?.fee;

  const defaultPkgKey = matchedPkg
    ? matchedPkg.id
    : existingName
      ? "__existing__"
      : (packages[0]?.id ?? "__custom__");

  const defaultPkgName =
    matchedPkg?.name ?? (existingName || packages[0]?.name || "");
  const defaultPkgFee = matchedPkg
    ? String(matchedPkg.fee)
    : existingName && existingFee !== undefined
      ? String(existingFee)
      : packages[0]
        ? String(packages[0].fee)
        : "";
  const defaultPkgDays = matchedPkg
    ? String(matchedPkg.days)
    : existingName
      ? String(existingDays)
      : packages[0]
        ? String(packages[0].days)
        : "";

  const defaultMode: "COLLECT_DUES" | "RENEW" =
    latestSub && latestSub.balanceDue > 0 ? "COLLECT_DUES" : "RENEW";

  const [modeInput, setModeInput] = useState<"COLLECT_DUES" | "RENEW" | null>(null);
  const [selectedPkgKey, setSelectedPkgKey] = useState<string>(defaultPkgKey);
  const [pkgName, setPkgName] = useState(defaultPkgName);
  const [pkgFee, setPkgFee] = useState(defaultPkgFee);
  const [pkgDays, setPkgDays] = useState(defaultPkgDays);
  const [amountInput, setAmountInput] = useState<string>("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<"CASH" | "RAAST" | "EASYPAISA">("CASH");

  const mode = modeInput ?? defaultMode;

  const packageOptions = useMemo(() => {
    const opts = packages.map((p) => {
      const isCurrent =
        Boolean(existingName) &&
        p.name.toLowerCase() === existingName.toLowerCase();
      return {
        value: p.id,
        label: `${p.name} — ${formatPKR(p.fee)}`,
        hint: isCurrent ? `${p.days} Days · Existing` : `${p.days} Days`,
      };
    });

    if (existingName && !matchedPkg) {
      opts.unshift({
        value: "__existing__",
        label:
          hasExistingFee && existingFee !== undefined
            ? `${existingName} — ${formatPKR(existingFee)}`
            : existingName,
        hint: `${existingDays} Days · Existing`,
      });
    }

    opts.push({
      value: "__custom__",
      label: "Custom Package",
      hint: "Enter custom plan",
    });

    return opts;
  }, [existingDays, existingFee, existingName, hasExistingFee, matchedPkg, packages]);

  function handlePackageChange(nextKey: string) {
    setValidationError(null);
    setSelectedPkgKey(nextKey);
    if (nextKey === "__existing__") {
      setPkgName(existingName);
      setPkgFee(existingFee !== undefined ? String(existingFee) : "");
      setPkgDays(String(existingDays));
      return;
    }

    const found = packages.find((p) => p.id === nextKey);
    if (found) {
      setPkgName(found.name);
      setPkgFee(String(found.fee));
      setPkgDays(String(found.days));
    }
  }

  const paymentMutation = useMutation({
    meta: {
      pendingTitle: "Recording Payment...",
      pendingMessage: "Updating membership balance and ledger receipt.",
    },
    mutationFn: () => {
      if (mode === "COLLECT_DUES") {
        return apiFetch(`/api/members/${member.id}/payments`, {
          method: "POST",
          body: JSON.stringify({
            mode: "COLLECT_DUES",
            subscriptionId: latestSub?.id,
            amount: Number(amountInput),
            paymentMethod: payMethod,
          }),
        });
      }
      return apiFetch(`/api/members/${member.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          mode: "RENEW",
          packageName: pkgName.trim(),
          durationDays: Number(pkgDays),
          totalFee: Number(pkgFee),
          discount: 0,
          paidAmount: Number(amountInput),
          paymentMethod: payMethod,
        }),
      });
    },
    onSuccess: () => {
      cache.invalidateMembers(member.id);
      cache.invalidateAttendance();
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);

    if (mode === "RENEW") {
      if (pkgName.trim().length < 2) {
        setValidationError("Enter a package name (minimum 2 characters).");
        return;
      }
      const parsedPkgFee = Number(pkgFee);
      if (!pkgFee.trim() || !Number.isFinite(parsedPkgFee) || parsedPkgFee < 0) {
        setValidationError("Enter the renewal package fee.");
        return;
      }
      const parsedDays = Number(pkgDays);
      if (!pkgDays.trim() || !Number.isFinite(parsedDays) || parsedDays < 1) {
        setValidationError("Enter renewal duration in days.");
        return;
      }
    }

    const parsedPay = Number(amountInput);
    if (!amountInput.trim() || !Number.isFinite(parsedPay)) {
      setValidationError(
        mode === "COLLECT_DUES"
          ? "Enter the dues amount collected."
          : "Enter the amount paid now (enter 0 if unpaid)."
      );
      return;
    }
    if (mode === "COLLECT_DUES" && parsedPay <= 0) {
      setValidationError("Dues payment must be greater than 0.");
      return;
    }
    if (parsedPay < 0) {
      setValidationError("Amount cannot be negative.");
      return;
    }

    paymentMutation.mutate();
  }

  const modalError =
    validationError ??
    (paymentMutation.error instanceof ApiError
      ? paymentMutation.error.message
      : paymentMutation.error
        ? "Payment failed. Please verify inputs."
        : null);

  const fillSuggestion =
    mode === "COLLECT_DUES"
      ? latestSub?.balanceDue ?? 0
      : Number(pkgFee) || 0;

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="bg-surface-subtle p-1 rounded-md border border-outline-variant grid grid-cols-2 gap-1">
        <button
          type="button"
          disabled={!latestSub || latestSub.balanceDue === 0}
          onClick={() => {
            setValidationError(null);
            setModeInput("COLLECT_DUES");
            setAmountInput("");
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
            setValidationError(null);
            setModeInput("RENEW");
            setAmountInput("");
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

      {mode === "COLLECT_DUES" && latestSub && (
        <div className="rounded-md border border-outline-variant bg-surface-subtle px-3 py-2.5 flex items-center justify-between gap-2 text-[12px]">
          <span className="text-on-surface-variant">Existing Plan</span>
          <span className="font-semibold text-on-surface truncate">
            {latestSub.packageName}
          </span>
        </div>
      )}

      {mode === "RENEW" && (
        <div className="flex flex-col gap-3">
          {packageOptions.length > 1 && (
            <FormField label="Membership Package *" htmlFor="collect-pkg-select">
              <Select
                id="collect-pkg-select"
                value={selectedPkgKey}
                onValueChange={handlePackageChange}
                options={packageOptions}
                searchable={false}
                className="w-full"
              />
            </FormField>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Package Name *" className="sm:col-span-1">
              <Input
                type="text"
                value={pkgName}
                onChange={(e) => {
                  setSelectedPkgKey("__custom__");
                  setPkgName(e.target.value);
                }}
                placeholder="e.g., Monthly Gym"
              />
            </FormField>
            <FormField label="Fee *">
              <Input
                type="number"
                min="0"
                prefixSlot="Rs."
                value={pkgFee}
                onChange={(e) => setPkgFee(e.target.value)}
                placeholder="4500"
                className="tabular-nums"
              />
            </FormField>
            <FormField label="Duration (Days) *">
              <Input
                type="number"
                min="1"
                value={pkgDays}
                onChange={(e) => setPkgDays(e.target.value)}
                placeholder="30"
                className="tabular-nums"
              />
            </FormField>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="collect-modal-amt"
            className="text-[12px] font-semibold text-on-surface"
          >
            Amount Paying Now *
          </label>
          {fillSuggestion > 0 && (
            <button
              type="button"
              onClick={() => {
                setValidationError(null);
                setAmountInput(String(fillSuggestion));
              }}
              className="text-[11px] font-semibold text-primary hover:underline tabular-nums"
            >
              Fill {formatPKR(fillSuggestion)}
            </button>
          )}
        </div>
        <Input
          id="collect-modal-amt"
          type="number"
          min="0"
          required
          prefixSlot="Rs."
          value={amountInput}
          onChange={(e) => {
            setValidationError(null);
            setAmountInput(e.target.value);
          }}
          placeholder="Enter amount"
          className="tabular-nums"
        />
      </div>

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
          onClick={onClose}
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
  );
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
  const { data: session } = useAuthSession({ requireStaff: true });
  const branchQuery = useBranchSettingsQuery(open && Boolean(session));

  const packages = useMemo(
    () =>
      resolveBranchPackages(
        branchQuery.data?.branch.weeklyTimings ?? session?.branch?.weeklyTimings
      ),
    [branchQuery.data?.branch.weeklyTimings, session?.branch?.weeklyTimings]
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={member ? `Collect Fee — ${member.name}` : "Collect Fee"}
      description={
        member
          ? `Member #${formatMemberDigits(member.memberCode)} · Clear pending dues or renew next package`
          : undefined
      }
      maxWidth="lg"
    >
      {member && (
        <CollectFeeForm
          key={`${member.id}:${member.latestSubscription?.id ?? "none"}:${member.latestSubscription?.packageName ?? "none"}:${packages.length}`}
          member={member}
          packages={packages}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Modal>
  );
}
