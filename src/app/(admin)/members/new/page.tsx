"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { FormField, Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { ApiError, apiFetch, formatPKR, formatShortDate } from "@/lib/client-api";
import { resolveBranchPackages } from "@/lib/packages";
import { queryKeys, useBranchSettingsQuery, useInvalidateFitOpsCache } from "@/lib/queries";
import { useAuthSession } from "@/lib/useAuthSession";

const DEFAULT_TRAINER_OPTION = { value: "", label: "None / Self-Workout" };

type PayMethod = "CASH" | "RAAST" | "EASYPAISA";

function RegisterMemberInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useAuthSession({ requireStaff: true });
  const branchQuery = useBranchSettingsQuery(Boolean(session));
  const trainersQuery = useQuery<{
    employees: Array<{ id: string; name: string; shiftAccess: string | null }>;
  }>({
    queryKey: queryKeys.trainers,
    queryFn: () => apiFetch("/api/employees?type=TRAINER&activeOnly=true"),
    enabled: Boolean(session),
    retry: false,
  });
  const cache = useInvalidateFitOpsCache();

  const [name, setName] = useState(() => searchParams.get("name") ?? "");
  const [phone, setPhone] = useState(() => searchParams.get("phone") ?? "");
  const [gender, setGender] = useState<"MALE" | "FEMALE">(() =>
    searchParams.get("gender") === "FEMALE" ? "FEMALE" : "MALE"
  );
  const [joiningDate, setJoiningDate] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [assignedTrainer, setAssignedTrainer] = useState("");

  const [createPortalAccount, setCreatePortalAccount] = useState(false);
  const [email, setEmail] = useState("");

  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [manualPkgName, setManualPkgName] = useState("");
  const [manualPkgFee, setManualPkgFee] = useState("");
  const [manualPkgDays, setManualPkgDays] = useState("");
  const [startDate, setStartDate] = useState("");
  const [includeRegFee, setIncludeRegFee] = useState(true);
  const [regFeeAmountInput, setRegFeeAmountInput] = useState<string>("");
  const [discount, setDiscount] = useState("");
  const [paidAmountInput, setPaidAmountInput] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>("CASH");
  const [promisedDueDate, setPromisedDueDate] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const today = new Date().toISOString().slice(0, 10);
      setJoiningDate((prev) => prev || today);
      setStartDate((prev) => prev || today);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const trainerOptions = useMemo(() => {
    const list = trainersQuery.data?.employees ?? [];
    return [
      DEFAULT_TRAINER_OPTION,
      ...list.map((t) => ({
        value: t.name,
        label: t.name,
        hint: t.shiftAccess ?? "Trainer",
      })),
    ];
  }, [trainersQuery.data?.employees]);

  const packages = useMemo(
    () =>
      resolveBranchPackages(
        branchQuery.data?.branch.weeklyTimings ?? session?.branch?.weeklyTimings
      ),
    [branchQuery.data?.branch.weeklyTimings, session?.branch?.weeklyTimings]
  );

  const packageOptions = useMemo(() => {
    const opts = packages.map((p) => ({
      value: p.id,
      label: `${p.name} — ${formatPKR(p.fee)}`,
      hint: `${p.days} Days`,
    }));
    if (opts.length > 0) {
      opts.push({
        value: "__custom__",
        label: "Custom Package",
        hint: "Manual plan & fee",
      });
    }
    return opts;
  }, [packages]);

  const defaultBranchRegFee =
    branchQuery.data?.branch.defaultRegFee ?? session?.branch?.defaultRegFee ?? 2000;
  const effectiveSelectedPkgId =
    selectedPkgId ?? (packages[0]?.id ?? "__custom__");
  const isCustomPkg =
    packages.length === 0 || effectiveSelectedPkgId === "__custom__";
  const selectedPresetPkg = isCustomPkg
    ? null
    : packages.find((p) => p.id === effectiveSelectedPkgId) ?? packages[0] ?? null;

  const activePkgName = selectedPresetPkg
    ? selectedPresetPkg.name
    : manualPkgName.trim() || "Membership Package";
  const activePkgFee = selectedPresetPkg
    ? selectedPresetPkg.fee
    : Math.max(0, Number(manualPkgFee) || 0);
  const activePkgDays = selectedPresetPkg
    ? selectedPresetPkg.days
    : Math.max(1, Number(manualPkgDays) || 30);

  const regFeeNum = includeRegFee ? Math.max(0, Number(regFeeAmountInput) || 0) : 0;
  const discountNum = Math.max(0, Number(discount) || 0);
  const grandTotal = Math.max(0, activePkgFee + regFeeNum - discountNum);
  const paidNum = Math.max(0, Number(paidAmountInput) || 0);
  const balanceDue = Math.max(0, grandTotal - paidNum);

  const expiryPreview = useMemo(() => {
    if (!startDate) return "—";
    const d = new Date(startDate);
    if (Number.isNaN(d.getTime())) return "—";
    d.setDate(d.getDate() + activePkgDays);
    return formatShortDate(d);
  }, [activePkgDays, startDate]);

  const registerMutation = useMutation({
    meta: {
      pendingTitle: "Registering Member...",
      pendingMessage: "Creating member profile and recording fee payment.",
    },
    mutationFn: () =>
      apiFetch<{ member: { id: string } }>("/api/members", {
        method: "POST",
        body: JSON.stringify({
          name,
          phone,
          email: email.trim() || undefined,
          emergencyPhone: emergencyPhone.trim() || undefined,
          gender,
          joiningDate: joiningDate || undefined,
          assignedTrainer: assignedTrainer || null,
          createPortalAccount,
          packageName: activePkgName,
          durationDays: activePkgDays,
          startDate: startDate || undefined,
          packageFee: activePkgFee,
          discount: discountNum,
          includeRegFee,
          regFeeAmount: regFeeNum,
          paidAmount: paidNum,
          paymentMethod,
          promisedDueDate:
            balanceDue > 0 && promisedDueDate ? promisedDueDate : null,
        }),
      }),
    onSuccess: (res) => {
      cache.invalidateMembers(res.member.id);
      router.push(`/members/${res.member.id}`);
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);
    if (!name.trim()) {
      setValidationError("Member full name is required.");
      return;
    }
    if (!phone.trim()) {
      setValidationError("Member phone number is required.");
      return;
    }
    if (isCustomPkg) {
      if (manualPkgName.trim().length < 2) {
        setValidationError("Enter a package name (minimum 2 characters).");
        return;
      }
      if (!manualPkgFee.trim() || Number(manualPkgFee) < 0) {
        setValidationError("Enter the package fee amount.");
        return;
      }
      if (!manualPkgDays.trim() || Number(manualPkgDays) < 1) {
        setValidationError("Enter package duration in days.");
        return;
      }
    }
    if (includeRegFee && !regFeeAmountInput.trim()) {
      setValidationError("Enter the registration fee amount or uncheck it.");
      return;
    }
    if (!paidAmountInput.trim()) {
      setValidationError("Enter the amount paid today (enter 0 if unpaid).");
      return;
    }
    if (paidNum > grandTotal) {
      setValidationError(
        `Amount paid today cannot exceed grand total (${formatPKR(grandTotal)}).`
      );
      return;
    }
    registerMutation.mutate();
  }

  const errorMessage =
    validationError ??
    (registerMutation.error instanceof ApiError
      ? registerMutation.error.message
      : registerMutation.error
        ? "Failed to register member."
        : null);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-on-surface-variant">
          New member enrollment · {session?.branch?.name ?? ""}
        </span>
        <Link
          href="/members"
          className={buttonVariants({ variant: "secondary", size: "md" })}
        >
          Back to Directory
        </Link>
      </div>

      {errorMessage && (
        <div className="rounded-md border border-error/40 bg-error-container px-4 py-3 text-[13px] text-on-error-container">
          {errorMessage}
        </div>
      )}

      <form
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        <div className="lg:col-span-8 flex flex-col gap-5">
          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-3 border-b border-outline-variant">
              <Icon name="person" className="h-4 w-4 text-primary" />
              <h2 className="text-[15px] font-semibold text-on-surface">
                Personal &amp; Contact Details
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Full Name *" htmlFor="m-name">
                <Input
                  id="m-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Bilal Ahmed"
                />
              </FormField>

              <FormField label="WhatsApp / Phone Number *" htmlFor="m-phone">
                <Input
                  id="m-phone"
                  type="tel"
                  required
                  prefixSlot="+92"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="300-1234567"
                  className="tabular-nums"
                />
              </FormField>

              <div className="sm:col-span-2 flex flex-col gap-1.5 max-w-md">
                <span className="text-[12px] font-semibold text-on-surface">
                  Gender / Shift *
                </span>
                <div className="bg-surface-subtle p-1 rounded-md border border-outline-variant grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setGender("MALE")}
                    className={`h-8 px-3 rounded text-[12px] font-medium transition-colors duration-150 ${
                      gender === "MALE"
                        ? "bg-surface text-on-surface border border-outline-variant font-semibold"
                        : "text-on-surface-variant border border-transparent hover:text-on-surface"
                    }`}
                  >
                    Male (Gents Shift)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender("FEMALE")}
                    className={`h-8 px-3 rounded text-[12px] font-medium transition-colors duration-150 ${
                      gender === "FEMALE"
                        ? "bg-surface text-on-surface border border-outline-variant font-semibold"
                        : "text-on-surface-variant border border-transparent hover:text-on-surface"
                    }`}
                  >
                    Female (Ladies Shift)
                  </button>
                </div>
              </div>

              <FormField label="Joining Date *" htmlFor="m-join">
                <Input
                  id="m-join"
                  type="date"
                  required
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="tabular-nums"
                />
              </FormField>

              <FormField label="Assigned Floor Trainer" htmlFor="m-trainer">
                <Select
                  id="m-trainer"
                  value={assignedTrainer}
                  onValueChange={setAssignedTrainer}
                  options={trainerOptions}
                  searchable={false}
                  className="w-full"
                />
              </FormField>

              <FormField label="Email Address (Optional)" htmlFor="m-email-opt">
                <Input
                  id="m-email-opt"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="bilal.ahmed@email.com"
                />
              </FormField>

              <FormField
                label="Emergency Contact Number"
                htmlFor="m-emerg"
                className="max-w-sm"
              >
                <Input
                  id="m-emerg"
                  type="tel"
                  prefixSlot="+92"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="321-7654321"
                  className="tabular-nums"
                />
              </FormField>
            </div>
          </Card>

          <Card padding="md" className="border-primary/60 flex flex-col gap-4">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={createPortalAccount}
                onChange={(e) => setCreatePortalAccount(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/20"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-[14px] font-semibold text-on-surface">
                  Create Member Login Account &amp; Send Password via Email
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  Disabled by default. Allows member to log in, check expiry, view receipts,
                  and self-mark attendance (same email can link to multiple gyms).
                </span>
              </div>
            </label>

            {createPortalAccount && (
              <div className="flex flex-col gap-3 pt-3 border-t border-outline-variant">
                <FormField
                  label="Member Email Address *"
                  htmlFor="m-email"
                  className="max-w-md"
                >
                  <Input
                    id="m-email"
                    type="email"
                    required={createPortalAccount}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="bilal.ahmed@email.com"
                  />
                </FormField>
                <div className="bg-primary-container border border-primary/30 rounded-md p-3 text-[12px] text-on-primary-container">
                  A secure temporary password will be automatically generated and emailed to{" "}
                  <strong className="font-semibold">{email || "the member"}</strong>{" "}
                  upon saving. Member will be required to change it on first login.
                </div>
              </div>
            )}
          </Card>

          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-3 border-b border-outline-variant">
              <Icon name="payments" className="h-4 w-4 text-primary" />
              <h2 className="text-[15px] font-semibold text-on-surface">
                Membership Package &amp; Fee Collection
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
              {packages.length > 0 ? (
                <FormField label="Select Package *" htmlFor="m-pkg" className="sm:col-span-6">
                  <Select
                    id="m-pkg"
                    value={effectiveSelectedPkgId}
                    onValueChange={(v) => setSelectedPkgId(v)}
                    options={packageOptions}
                    searchable={false}
                    className="w-full"
                  />
                </FormField>
              ) : (
                <div className="sm:col-span-6 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-on-surface">
                      Package Plan *
                    </span>
                    <Link
                      href="/settings"
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Add plans in Settings
                    </Link>
                  </div>
                  <div className="h-9 px-3 flex items-center bg-surface-subtle border border-outline-variant rounded-md text-[12px] text-on-surface-variant">
                    No saved packages — enter plan details below
                  </div>
                </div>
              )}
              <FormField label="Start Date" htmlFor="m-start" className="sm:col-span-3">
                <Input
                  id="m-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="tabular-nums"
                />
              </FormField>
              <div className="sm:col-span-3 flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-on-surface-variant">
                  Expiry Date
                </span>
                <div className="h-9 px-3 flex items-center bg-surface-subtle border border-outline-variant rounded-md text-[13px] text-on-surface-variant tabular-nums">
                  {expiryPreview}
                </div>
              </div>
            </div>

            {isCustomPkg && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 rounded-md border border-outline-variant bg-surface-subtle p-3">
                <FormField label="Package Name *" htmlFor="m-pkg-name" className="sm:col-span-6">
                  <Input
                    id="m-pkg-name"
                    type="text"
                    value={manualPkgName}
                    onChange={(e) => setManualPkgName(e.target.value)}
                    placeholder="e.g., Monthly Strength + Cardio"
                  />
                </FormField>
                <FormField label="Package Fee *" htmlFor="m-pkg-fee" className="sm:col-span-3">
                  <Input
                    id="m-pkg-fee"
                    type="number"
                    min="0"
                    prefixSlot="Rs."
                    value={manualPkgFee}
                    onChange={(e) => setManualPkgFee(e.target.value)}
                    placeholder="4500"
                    className="tabular-nums"
                  />
                </FormField>
                <FormField label="Duration (Days) *" htmlFor="m-pkg-days" className="sm:col-span-3">
                  <Input
                    id="m-pkg-days"
                    type="number"
                    min="1"
                    value={manualPkgDays}
                    onChange={(e) => setManualPkgDays(e.target.value)}
                    placeholder="30"
                    className="tabular-nums"
                  />
                </FormField>
              </div>
            )}

            <div className="bg-background border border-outline-variant rounded-md p-3.5 flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRegFee}
                  onChange={(e) => setIncludeRegFee(e.target.checked)}
                  className="h-4 w-4 rounded border-outline-variant text-primary"
                />
                <div>
                  <span className="text-[13px] font-semibold text-on-surface block">
                    Include One-Time Registration / Admission Fee
                  </span>
                  <span className="text-[12px] text-on-surface-variant">
                    Charged once on initial signup; waived on future renewals
                  </span>
                </div>
              </label>

              <div className="flex items-center gap-2">
                {includeRegFee && defaultBranchRegFee > 0 && (
                  <button
                    type="button"
                    onClick={() => setRegFeeAmountInput(String(defaultBranchRegFee))}
                    className="text-[11px] font-semibold text-primary hover:underline whitespace-nowrap"
                  >
                    Use default ({formatPKR(defaultBranchRegFee)})
                  </button>
                )}
                <Input
                  type="number"
                  min="0"
                  step="100"
                  prefixSlot="Rs."
                  disabled={!includeRegFee}
                  value={regFeeAmountInput}
                  onChange={(e) => setRegFeeAmountInput(e.target.value)}
                  placeholder="Enter fee"
                  containerClassName="w-36"
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <FormField label="Discount" htmlFor="m-disc">
                <Input
                  id="m-disc"
                  type="number"
                  min="0"
                  step="100"
                  prefixSlot="Rs."
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="0"
                  className="tabular-nums"
                />
              </FormField>

              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-on-surface-variant">
                  Total Payable
                </span>
                <div className="h-9 px-3 flex items-center bg-surface-subtle border border-outline-variant rounded-md text-[13px] font-semibold text-on-surface tabular-nums">
                  {formatPKR(grandTotal)}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="m-paid"
                    className="text-[12px] font-semibold text-on-surface"
                  >
                    Amount Paid Today *
                  </label>
                  {grandTotal > 0 && (
                    <button
                      type="button"
                      onClick={() => setPaidAmountInput(String(grandTotal))}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Fill full
                    </button>
                  )}
                </div>
                <Input
                  id="m-paid"
                  type="number"
                  min="0"
                  step="100"
                  required
                  prefixSlot="Rs."
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  placeholder="Enter amount"
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-on-surface">
                Payment Method *
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { value: "CASH", label: "Cash" },
                    { value: "RAAST", label: "Raast / Bank" },
                    { value: "EASYPAISA", label: "EasyPaisa / JazzCash" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setPaymentMethod(m.value)}
                    className={`h-9 px-3 rounded-md border text-[13px] font-medium transition-colors duration-150 ${
                      paymentMethod === m.value
                        ? "border-primary bg-primary-container text-primary font-semibold"
                        : "border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {balanceDue > 0 && (
              <div className="bg-error-container border border-error/30 rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-on-error-container tabular-nums">
                  ▼ Remaining Balance Due: {formatPKR(balanceDue)}
                </span>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="m-due-date"
                    className="text-[12px] font-semibold text-on-error-container"
                  >
                    Promised Due Date
                  </label>
                  <Input
                    id="m-due-date"
                    inputSize="sm"
                    type="date"
                    value={promisedDueDate}
                    onChange={(e) => setPromisedDueDate(e.target.value)}
                    containerClassName="w-40"
                    className="tabular-nums"
                  />
                </div>
              </div>
            )}
          </Card>
        </div>

        <Card
          padding="md"
          className="lg:col-span-4 lg:sticky lg:top-6 flex flex-col gap-4"
        >
          <header className="pb-3 border-b border-outline-variant flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-on-surface">
              Fee Breakdown
            </h2>
            <StatusPill variant={createPortalAccount ? "success" : "neutral"}>
              {createPortalAccount ? "Email Login" : "Desk Only"}
            </StatusPill>
          </header>

          <div className="flex flex-col gap-2 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">{activePkgName}</span>
              <span className="text-on-surface tabular-nums font-medium">
                {formatPKR(activePkgFee)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">One-Time Registration Fee</span>
              <span className="text-on-surface tabular-nums font-medium">
                {formatPKR(regFeeNum)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">Discount</span>
              <span className="text-on-surface-variant tabular-nums">
                - {formatPKR(discountNum)}
              </span>
            </div>
          </div>

          <hr className="border-outline-variant" />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-semibold text-on-surface">
                Grand Total
              </span>
              <span className="text-[18px] font-semibold text-on-surface tabular-nums">
                {formatPKR(grandTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-on-surface-variant">
                Paid Today ({paymentMethod})
              </span>
              <span className="font-semibold text-on-surface tabular-nums">
                {formatPKR(paidNum)}
              </span>
            </div>
          </div>

          {balanceDue > 0 && (
            <div className="bg-error-container text-on-error-container border border-error/30 rounded-md px-3 py-2.5 flex items-center justify-between">
              <span className="text-[13px] font-semibold">Balance Due</span>
              <span className="text-[16px] font-semibold tabular-nums">
                {formatPKR(balanceDue)}
              </span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={registerMutation.isPending}
            className="w-full"
          >
            {registerMutation.isPending
              ? "Saving Member..."
              : createPortalAccount
                ? "Save Member & Send Credentials"
                : "Save Member & Record Payment"}
          </Button>
        </Card>
      </form>
    </>
  );
}

export default function NewMemberPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <SkeletonBlock className="h-10 w-64" />
          <SkeletonBlock className="h-80 w-full rounded-lg" />
        </div>
      }
    >
      <RegisterMemberInner />
    </Suspense>
  );
}
