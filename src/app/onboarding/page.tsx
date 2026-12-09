"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormErrorBanner, FormField, Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ApiError, apiFetch } from "@/lib/client-api";
import {
  queryKeys,
  useBranchSettingsQuery,
  useInvalidateFitOpsCache,
} from "@/lib/queries";
import type { ShiftPolicy } from "@/lib/shift";
import { useAuthSession } from "@/lib/useAuthSession";

const CITY_OPTIONS = [
  { value: "Islamabad", label: "Islamabad" },
  { value: "Lahore", label: "Lahore" },
  { value: "Karachi", label: "Karachi" },
  { value: "Rawalpindi", label: "Rawalpindi" },
];

const SHIFT_POLICY_OPTIONS = [
  { value: "LADIES_ONLY", label: "Ladies Only" },
  { value: "GENTS_ONLY", label: "Gents Only" },
  { value: "MIXED", label: "Mixed / Open" },
];

const SUNDAY_OPTIONS = [
  { value: "CLOSED", label: "Closed" },
  { value: "REDUCED", label: "Open (Reduced Hours)" },
  { value: "REGULAR", label: "Open (Regular Shifts)" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, loading: sessionLoading } = useAuthSession({
    requireStaff: true,
  });
  const cache = useInvalidateFitOpsCache();
  const branchQuery = useBranchSettingsQuery(Boolean(session));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [draft, setDraft] = useState<{
    gymName?: string;
    branchName?: string;
    city?: string;
    address?: string;
    phone?: string;
    whatsappNumber?: string;
    enforceGenderShifts?: boolean;
    ladiesStart?: string;
    ladiesEnd?: string;
    ladiesPolicy?: ShiftPolicy;
    gentsStart?: string;
    gentsEnd?: string;
    gentsPolicy?: ShiftPolicy;
    sundayStatus?: "CLOSED" | "REDUCED" | "REGULAR";
    defaultRegFee?: string;
  }>({});

  const loaded = branchQuery.data?.branch;
  const gymName = draft.gymName ?? loaded?.tenant.name ?? "";
  const branchName = draft.branchName ?? loaded?.name ?? "";
  const city = draft.city ?? loaded?.city ?? "Islamabad";
  const address =
    draft.address ??
    (loaded?.address === "Update branch address during setup"
      ? ""
      : loaded?.address ?? "");
  const phone = draft.phone ?? loaded?.phone ?? "";
  const whatsappNumber = draft.whatsappNumber ?? loaded?.whatsappNumber ?? "";
  const enforceGenderShifts =
    draft.enforceGenderShifts ?? loaded?.enforceGenderShifts ?? true;
  const ladiesStart =
    draft.ladiesStart ?? loaded?.weeklyTimings?.mondayToSaturday?.morning?.start ?? "10:00";
  const ladiesEnd =
    draft.ladiesEnd ?? loaded?.weeklyTimings?.mondayToSaturday?.morning?.end ?? "16:00";
  const ladiesPolicy =
    draft.ladiesPolicy ??
    loaded?.weeklyTimings?.mondayToSaturday?.morning?.policy ??
    "LADIES_ONLY";
  const gentsStart =
    draft.gentsStart ?? loaded?.weeklyTimings?.mondayToSaturday?.evening?.start ?? "16:00";
  const gentsEnd =
    draft.gentsEnd ?? loaded?.weeklyTimings?.mondayToSaturday?.evening?.end ?? "23:00";
  const gentsPolicy =
    draft.gentsPolicy ??
    loaded?.weeklyTimings?.mondayToSaturday?.evening?.policy ??
    "GENTS_ONLY";
  const sundayStatus =
    draft.sundayStatus ?? loaded?.weeklyTimings?.sunday?.status ?? "CLOSED";
  const defaultRegFee =
    draft.defaultRegFee ?? (loaded ? String(loaded.defaultRegFee) : "2000");

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/settings/branch", {
        method: "PATCH",
        body: JSON.stringify({
          gymName,
          name: branchName,
          city,
          address,
          phone,
          whatsappNumber,
          defaultRegFee: Number(defaultRegFee) || 0,
          enforceGenderShifts,
          markOnboardingComplete: true,
          weeklyTimings: {
            timezone: "Asia/Karachi",
            enforceGenderShifts,
            mondayToSaturday: {
              morning: {
                label: "Morning Slot",
                start: ladiesStart,
                end: ladiesEnd,
                policy: ladiesPolicy,
              },
              evening: {
                label: "Evening Slot",
                start: gentsStart,
                end: gentsEnd,
                policy: gentsPolicy,
              },
            },
            sunday: {
              status: sundayStatus,
              note:
                sundayStatus === "CLOSED"
                  ? "Weekly maintenance and deep cleaning"
                  : "Open Sunday schedule",
            },
          },
        }),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.authMe }),
        cache.invalidateBranchAndNotices(),
      ]);
      router.replace("/dashboard");
    },
  });

  if (sessionLoading || !session) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="max-w-3xl mx-auto flex flex-col gap-4 pt-8">
          <SkeletonBlock className="h-12 w-72" />
          <SkeletonBlock className="h-96 w-full rounded-lg" />
        </div>
      </main>
    );
  }

  const errorMessage =
    saveMutation.error instanceof ApiError
      ? saveMutation.error.message
      : saveMutation.error
        ? "Failed to save branch settings."
        : branchQuery.error instanceof ApiError
          ? branchQuery.error.message
          : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Minimal Header with 3-Step Stepper */}
      <header className="h-14 bg-surface border-b border-outline-variant px-5">
        <div className="max-w-5xl h-full mx-auto flex items-center justify-between gap-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="8" height="8" rx="2" fill="#FFFFFF" />
                <rect x="13" y="3" width="8" height="8" rx="2" fill="#E8EEFC" />
                <rect x="3" y="13" width="8" height="8" rx="2" fill="#E8EEFC" />
                <path
                  d="M13 17H21M17 13V21"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="text-[16px] font-semibold tracking-tight text-on-surface">
              FitOps
            </span>
          </Link>

          <nav aria-label="Onboarding steps" className="hidden md:flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center text-[11px] font-semibold tabular-nums">
                1
              </span>
              <span className="text-[12px] font-semibold text-on-surface">
                Gym Profile
              </span>
            </div>
            <span className="w-5 h-px bg-outline-variant" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-primary-container text-primary border border-primary/25 flex items-center justify-center text-[11px] font-semibold tabular-nums">
                2
              </span>
              <span className="text-[12px] font-medium text-on-surface">
                Timings &amp; Shifts
              </span>
            </div>
            <span className="w-5 h-px bg-outline-variant" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-primary-container text-primary border border-primary/25 flex items-center justify-center text-[11px] font-semibold tabular-nums">
                3
              </span>
              <span className="text-[12px] font-medium text-on-surface">
                Default Fees
              </span>
            </div>
          </nav>

          <ThemeToggle compact />
        </div>
      </header>

      <main className="flex-1 py-8 px-5">
        <div className="max-w-3xl w-full mx-auto flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="text-[22px] font-semibold text-on-surface">
              Set up your gym branch
            </h1>
            <p className="text-[13px] text-on-surface-variant">
              Configure your branch identity, gender-shift hours, and one-time admission fee before inviting reception staff.
            </p>
          </div>

          <FormErrorBanner message={errorMessage} />

          {branchQuery.isLoading ? (
            <Card padding="md" className="flex flex-col gap-5">
              <SkeletonBlock className="h-6 w-40" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SkeletonBlock className="h-9 w-full" />
                <SkeletonBlock className="h-9 w-full" />
                <SkeletonBlock className="h-9 w-full" />
                <SkeletonBlock className="h-9 w-full" />
              </div>
              <SkeletonBlock className="h-32 w-full" />
            </Card>
          ) : (
            <Card padding="md">
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  const errs: Record<string, string> = {};
                  if (gymName.trim().length < 2) errs.gymName = "Gym name is required.";
                  if (branchName.trim().length < 2) errs.branchName = "Branch name is required.";
                  if (whatsappNumber.trim().length < 6) errs.whatsappNumber = "Enter a valid WhatsApp number.";
                  if (phone.trim().length < 6) errs.phone = "Enter a valid branch phone number.";
                  if (address.trim().length < 3) errs.address = "Branch address is required.";
                  if (Object.keys(errs).length > 0) {
                    setFieldErrors(errs);
                    return;
                  }
                  setFieldErrors({});
                  saveMutation.mutate();
                }}
                className="flex flex-col gap-6"
              >
                {/* Section 1 */}
                <section className="flex flex-col gap-4">
                  <div>
                    <h2 className="text-[15px] font-semibold text-on-surface">
                      1. Gym Details
                    </h2>
                    <p className="text-[12px] text-on-surface-variant">
                      Shown on member fee receipts and WhatsApp renewal reminders.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <FormField label="Gym Name" htmlFor="onb-gym" error={fieldErrors.gymName}>
                      <Input
                        id="onb-gym"
                        type="text"
                        invalid={Boolean(fieldErrors.gymName)}
                        value={gymName}
                        onChange={(e) => {
                          setFieldErrors((p) => ({ ...p, gymName: "" }));
                          setDraft((d) => ({ ...d, gymName: e.target.value }));
                        }}
                      />
                    </FormField>
                    <FormField label="Branch Name" htmlFor="onb-branch" error={fieldErrors.branchName}>
                      <Input
                        id="onb-branch"
                        type="text"
                        invalid={Boolean(fieldErrors.branchName)}
                        value={branchName}
                        onChange={(e) => {
                          setFieldErrors((p) => ({ ...p, branchName: "" }));
                          setDraft((d) => ({ ...d, branchName: e.target.value }));
                        }}
                      />
                    </FormField>
                    <FormField label="City" htmlFor="onb-city">
                      <Select
                        id="onb-city"
                        value={city}
                        onValueChange={(v) => setDraft((d) => ({ ...d, city: v }))}
                        options={CITY_OPTIONS}
                        searchable={false}
                        className="w-full"
                      />
                    </FormField>
                    <FormField label="Branch WhatsApp" htmlFor="onb-wa" error={fieldErrors.whatsappNumber}>
                      <Input
                        id="onb-wa"
                        type="tel"
                        prefixSlot="+92"
                        invalid={Boolean(fieldErrors.whatsappNumber)}
                        value={whatsappNumber}
                        onChange={(e) => {
                          setFieldErrors((p) => ({ ...p, whatsappNumber: "" }));
                          setDraft((d) => ({
                            ...d,
                            whatsappNumber: e.target.value,
                          }));
                        }}
                        className="tabular-nums"
                      />
                    </FormField>
                    <FormField label="Branch Phone" htmlFor="onb-phone" error={fieldErrors.phone}>
                      <Input
                        id="onb-phone"
                        type="tel"
                        prefixSlot="+92"
                        invalid={Boolean(fieldErrors.phone)}
                        value={phone}
                        onChange={(e) => {
                          setFieldErrors((p) => ({ ...p, phone: "" }));
                          setDraft((d) => ({ ...d, phone: e.target.value }));
                        }}
                        className="tabular-nums"
                      />
                    </FormField>
                    <FormField label="Branch Address" htmlFor="onb-address" error={fieldErrors.address}>
                      <Input
                        id="onb-address"
                        type="text"
                        invalid={Boolean(fieldErrors.address)}
                        value={address}
                        onChange={(e) => {
                          setFieldErrors((p) => ({ ...p, address: "" }));
                          setDraft((d) => ({ ...d, address: e.target.value }));
                        }}
                      />
                    </FormField>
                  </div>
                </section>

                <hr className="border-outline-variant" />

                {/* Section 2 */}
                <section className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[15px] font-semibold text-on-surface">
                        2. Gender Shift Timings
                      </h2>
                      <p className="text-[12px] text-on-surface-variant">
                        Enforce check-in alerts if a member scans outside their assigned shift.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enforceGenderShifts}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            enforceGenderShifts: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-outline-variant text-primary"
                      />
                      <span className="text-[12px] font-semibold text-on-surface">
                        Enable Gender-Segregated Shifts
                      </span>
                    </label>
                  </div>

                  <div className="bg-background border border-outline-variant rounded-md p-3.5 flex flex-col gap-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-outline-variant">
                      <div>
                        <p className="text-[13px] font-semibold text-on-surface">
                          Morning Slot
                        </p>
                        <p className="text-[12px] text-on-surface-variant">
                          Monday – Saturday
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          inputSize="sm"
                          type="time"
                          value={ladiesStart}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, ladiesStart: e.target.value }))
                          }
                          className="tabular-nums"
                        />
                        <span className="text-[12px] text-on-surface-variant">to</span>
                        <Input
                          inputSize="sm"
                          type="time"
                          value={ladiesEnd}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, ladiesEnd: e.target.value }))
                          }
                          className="tabular-nums"
                        />
                        <Select
                          size="sm"
                          ariaLabel="Morning slot policy"
                          value={ladiesPolicy}
                          onValueChange={(v) =>
                            setDraft((d) => ({
                              ...d,
                              ladiesPolicy: v as ShiftPolicy,
                            }))
                          }
                          options={SHIFT_POLICY_OPTIONS}
                          searchable={false}
                          className="w-full sm:w-36"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-outline-variant">
                      <div>
                        <p className="text-[13px] font-semibold text-on-surface">
                          Evening Slot
                        </p>
                        <p className="text-[12px] text-on-surface-variant">
                          Monday – Saturday
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          inputSize="sm"
                          type="time"
                          value={gentsStart}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, gentsStart: e.target.value }))
                          }
                          className="tabular-nums"
                        />
                        <span className="text-[12px] text-on-surface-variant">to</span>
                        <Input
                          inputSize="sm"
                          type="time"
                          value={gentsEnd}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, gentsEnd: e.target.value }))
                          }
                          className="tabular-nums"
                        />
                        <Select
                          size="sm"
                          ariaLabel="Evening slot policy"
                          value={gentsPolicy}
                          onValueChange={(v) =>
                            setDraft((d) => ({
                              ...d,
                              gentsPolicy: v as ShiftPolicy,
                            }))
                          }
                          options={SHIFT_POLICY_OPTIONS}
                          searchable={false}
                          className="w-full sm:w-36"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-[13px] font-semibold text-on-surface">
                          Sunday Status
                        </p>
                        <p className="text-[12px] text-on-surface-variant">
                          Weekly maintenance &amp; deep cleaning
                        </p>
                      </div>
                      <Select
                        size="sm"
                        ariaLabel="Sunday status"
                        value={sundayStatus}
                        onValueChange={(v) =>
                          setDraft((d) => ({
                            ...d,
                            sundayStatus: v as "CLOSED" | "REDUCED" | "REGULAR",
                          }))
                        }
                        options={SUNDAY_OPTIONS}
                        searchable={false}
                        className="w-full sm:w-48"
                      />
                    </div>
                  </div>
                </section>

                <hr className="border-outline-variant" />

                {/* Section 3 */}
                <section className="flex flex-col gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold text-on-surface">
                      3. One-Time Registration Fee
                    </h2>
                    <p className="text-[12px] text-on-surface-variant">
                      Charged once to new members at registration and waived on monthly renewals.
                    </p>
                  </div>
                  <FormField
                    label="Default One-Time Admission Fee"
                    htmlFor="onb-reg-fee"
                    className="max-w-xs"
                  >
                    <Input
                      id="onb-reg-fee"
                      type="number"
                      min="0"
                      step="100"
                      prefixSlot="Rs."
                      value={defaultRegFee}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, defaultRegFee: e.target.value }))
                      }
                      className="tabular-nums"
                    />
                  </FormField>
                </section>

                <footer className="pt-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
                  {session.tenant?.onboardingCompleted ? (
                    <Link
                      href="/dashboard"
                      className={buttonVariants({ variant: "secondary", size: "md" })}
                    >
                      Back to Dashboard
                    </Link>
                  ) : (
                    <span className="text-[12px] text-on-surface-variant">
                      Complete branch setup to unlock your dashboard
                    </span>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    loading={saveMutation.isPending}
                    disabled={!loaded}
                  >
                    {saveMutation.isPending
                      ? "Saving Branch..."
                      : "Complete Setup & Open Dashboard"}
                  </Button>
                </footer>
              </form>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
