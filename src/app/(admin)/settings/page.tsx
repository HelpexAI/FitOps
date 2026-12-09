"use client";

import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormField, Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { CardListSkeleton, SkeletonBlock } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { ApiError, apiFetch, formatShortDate } from "@/lib/client-api";
import {
  type AnnouncementItem,
  queryKeys,
  useAnnouncementsQuery,
  useBranchSettingsQuery,
  useInvalidateFitOpsCache,
} from "@/lib/queries";
import type { ShiftPolicy } from "@/lib/shift";
import { useAuthSession } from "@/lib/useAuthSession";

const SHIFT_POLICY_OPTIONS = [
  { value: "LADIES_ONLY", label: "Ladies Only" },
  { value: "GENTS_ONLY", label: "Gents Only" },
  { value: "MIXED", label: "Mixed / Open" },
];

const AUDIENCE_OPTIONS = [
  { value: "ALL", label: "All Members & Staff" },
  { value: "MEMBERS_ONLY", label: "Members Only" },
  { value: "LADIES_SHIFT", label: "Ladies Shift Only" },
  { value: "GENTS_SHIFT", label: "Gents Shift Only" },
  { value: "STAFF_ONLY", label: "Staff Only" },
];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: session } = useAuthSession({ requireStaff: true });
  const cache = useInvalidateFitOpsCache();

  const branchQuery = useBranchSettingsQuery(Boolean(session));
  const announcementsQuery = useAnnouncementsQuery(Boolean(session));

  const loadedBranch = branchQuery.data?.branch;

  const [draftGymName, setDraftGymName] = useState<string | null>(null);
  const [draftWhatsapp, setDraftWhatsapp] = useState<string | null>(null);
  const [draftAddress, setDraftAddress] = useState<string | null>(null);
  const [draftRegFee, setDraftRegFee] = useState<string | null>(null);
  const [draftEnforce, setDraftEnforce] = useState<boolean | null>(null);
  const [draftMorningStart, setDraftMorningStart] = useState<string | null>(null);
  const [draftMorningEnd, setDraftMorningEnd] = useState<string | null>(null);
  const [draftMorningPolicy, setDraftMorningPolicy] =
    useState<ShiftPolicy | null>(null);
  const [draftEveningStart, setDraftEveningStart] = useState<string | null>(null);
  const [draftEveningEnd, setDraftEveningEnd] = useState<string | null>(null);
  const [draftEveningPolicy, setDraftEveningPolicy] =
    useState<ShiftPolicy | null>(null);
  const [draftSundayClosed, setDraftSundayClosed] = useState<boolean | null>(null);
  const [draftAttendanceFullScreen, setDraftAttendanceFullScreen] = useState<
    boolean | null
  >(null);

  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [targetAudience, setTargetAudience] =
    useState<AnnouncementItem["targetAudience"]>("ALL");
  const [isPinned, setIsPinned] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const gymName = draftGymName ?? loadedBranch?.tenant.name ?? "";
  const whatsappNumber = draftWhatsapp ?? loadedBranch?.whatsappNumber ?? "";
  const address = draftAddress ?? loadedBranch?.address ?? "";
  const defaultRegFee =
    draftRegFee ?? String(loadedBranch?.defaultRegFee ?? 2000);
  const enforceGenderShifts =
    draftEnforce ?? loadedBranch?.enforceGenderShifts ?? true;
  const morningStart =
    draftMorningStart ??
    loadedBranch?.weeklyTimings?.mondayToSaturday?.morning?.start ??
    "10:00";
  const morningEnd =
    draftMorningEnd ??
    loadedBranch?.weeklyTimings?.mondayToSaturday?.morning?.end ??
    "16:00";
  const morningPolicy =
    draftMorningPolicy ??
    loadedBranch?.weeklyTimings?.mondayToSaturday?.morning?.policy ??
    "LADIES_ONLY";
  const eveningStart =
    draftEveningStart ??
    loadedBranch?.weeklyTimings?.mondayToSaturday?.evening?.start ??
    "16:00";
  const eveningEnd =
    draftEveningEnd ??
    loadedBranch?.weeklyTimings?.mondayToSaturday?.evening?.end ??
    "23:00";
  const eveningPolicy =
    draftEveningPolicy ??
    loadedBranch?.weeklyTimings?.mondayToSaturday?.evening?.policy ??
    "GENTS_ONLY";
  const sundayClosed =
    draftSundayClosed ??
    loadedBranch?.weeklyTimings?.sunday?.status === "CLOSED";
  const attendanceFullScreen =
    draftAttendanceFullScreen ??
    loadedBranch?.weeklyTimings?.attendanceFullScreen ??
    false;

  const saveBranchMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/settings/branch", {
        method: "PATCH",
        body: JSON.stringify({
          gymName,
          name: loadedBranch?.name,
          whatsappNumber,
          address,
          defaultRegFee: Number(defaultRegFee) || 0,
          enforceGenderShifts,
          weeklyTimings: {
            timezone: "Asia/Karachi",
            enforceGenderShifts,
            attendanceFullScreen,
            mondayToSaturday: {
              morning: {
                label: "Morning Slot",
                start: morningStart,
                end: morningEnd,
                policy: morningPolicy,
              },
              evening: {
                label: "Evening Slot",
                start: eveningStart,
                end: eveningEnd,
                policy: eveningPolicy,
              },
            },
            sunday: {
              status: sundayClosed ? "CLOSED" : "REGULAR",
              note: sundayClosed
                ? "Weekly maintenance and deep cleaning"
                : "Open Sunday schedule",
            },
          },
        }),
      }),
    onSuccess: async () => {
      setStatusMessage("Branch schedule and receipt profile saved.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.authMe }),
        cache.invalidateBranchAndNotices(),
      ]);
    },
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/announcements", {
        method: "POST",
        body: JSON.stringify({
          title: noticeTitle,
          body: noticeBody,
          targetAudience,
          isPinned,
        }),
      }),
    onSuccess: () => {
      setNoticeTitle("");
      setNoticeBody("");
      setStatusMessage("Announcement published.");
      cache.invalidateBranchAndNotices();
    },
  });

  const togglePinMutation = useMutation({
    mutationFn: (item: AnnouncementItem) =>
      apiFetch("/api/announcements", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, isPinned: !item.isPinned }),
      }),
    onSuccess: () => {
      cache.invalidateBranchAndNotices();
    },
  });

  const errorMessage =
    (saveBranchMutation.error instanceof ApiError
      ? saveBranchMutation.error.message
      : null) ??
    (publishMutation.error instanceof ApiError
      ? publishMutation.error.message
      : null) ??
    (togglePinMutation.error instanceof ApiError
      ? togglePinMutation.error.message
      : null);

  const announcements = announcementsQuery.data?.announcements ?? [];

  return (
    <>
      {errorMessage && (
        <div className="rounded-md border border-error/40 bg-error-container px-4 py-3 text-[13px] text-on-error-container">
          {errorMessage}
        </div>
      )}
      {statusMessage && (
        <div className="rounded-md border border-success/40 bg-success-container px-4 py-3 text-[13px] text-on-success-container">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[52fr_48fr] gap-5 items-start">
        {branchQuery.isLoading ? (
          <div className="flex flex-col gap-4">
            <SkeletonBlock className="h-64 w-full rounded-lg" />
            <SkeletonBlock className="h-64 w-full rounded-lg" />
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStatusMessage(null);
              saveBranchMutation.mutate();
            }}
            className="flex flex-col gap-5"
          >
            <Card padding="md" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant">
                <h2 className="text-[15px] font-semibold text-on-surface">
                  Weekly Operating Hours &amp; Gender Shifts
                </h2>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enforceGenderShifts}
                    onChange={(e) => setDraftEnforce(e.target.checked)}
                    className="w-4 h-4 rounded border-outline-variant text-primary"
                  />
                  <span className="text-[12px] font-medium text-on-surface-variant">
                    Enforce Shift Rules
                  </span>
                </label>
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="bg-background border border-outline-variant rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[12px] font-semibold text-on-surface block mb-1.5">
                      Morning Slot
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Input
                        inputSize="sm"
                        type="time"
                        value={morningStart}
                        onChange={(e) => setDraftMorningStart(e.target.value)}
                        className="tabular-nums"
                      />
                      <span className="text-[12px] text-on-surface-variant">–</span>
                      <Input
                        inputSize="sm"
                        type="time"
                        value={morningEnd}
                        onChange={(e) => setDraftMorningEnd(e.target.value)}
                        className="tabular-nums"
                      />
                    </div>
                  </div>
                  <Select
                    size="sm"
                    ariaLabel="Morning shift policy"
                    value={morningPolicy}
                    onValueChange={(v) => setDraftMorningPolicy(v as ShiftPolicy)}
                    options={SHIFT_POLICY_OPTIONS}
                    searchable={false}
                    className="w-full sm:w-36"
                  />
                </div>

                <div className="bg-background border border-outline-variant rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[12px] font-semibold text-on-surface block mb-1.5">
                      Evening Slot
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Input
                        inputSize="sm"
                        type="time"
                        value={eveningStart}
                        onChange={(e) => setDraftEveningStart(e.target.value)}
                        className="tabular-nums"
                      />
                      <span className="text-[12px] text-on-surface-variant">–</span>
                      <Input
                        inputSize="sm"
                        type="time"
                        value={eveningEnd}
                        onChange={(e) => setDraftEveningEnd(e.target.value)}
                        className="tabular-nums"
                      />
                    </div>
                  </div>
                  <Select
                    size="sm"
                    ariaLabel="Evening shift policy"
                    value={eveningPolicy}
                    onValueChange={(v) => setDraftEveningPolicy(v as ShiftPolicy)}
                    options={SHIFT_POLICY_OPTIONS}
                    searchable={false}
                    className="w-full sm:w-36"
                  />
                </div>

                <label className="bg-background border border-outline-variant rounded-md p-3 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-[12px] font-semibold text-on-surface block">
                      Sunday Off-Day
                    </span>
                    <span className="text-[12px] text-on-surface-variant">
                      Weekly maintenance &amp; deep cleaning
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={sundayClosed}
                    onChange={(e) => setDraftSundayClosed(e.target.checked)}
                    className="w-4 h-4 rounded border-outline-variant text-primary"
                  />
                </label>

                <label className="bg-background border border-outline-variant rounded-md p-3 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-[12px] font-semibold text-on-surface block">
                      Full-Screen Attendance Mode
                    </span>
                    <span className="text-[12px] text-on-surface-variant">
                      Show the Attendance check-in screen full screen without the sidebar
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={attendanceFullScreen}
                    onChange={(e) => setDraftAttendanceFullScreen(e.target.checked)}
                    className="w-4 h-4 rounded border-outline-variant text-primary"
                  />
                </label>
              </div>
            </Card>

            <Card padding="md" className="flex flex-col gap-4">
              <h2 className="text-[15px] font-semibold text-on-surface pb-3 border-b border-outline-variant">
                Gym Profile &amp; Receipt Info
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField label="Gym Name">
                  <Input
                    type="text"
                    value={gymName}
                    onChange={(e) => setDraftGymName(e.target.value)}
                  />
                </FormField>
                <FormField label="WhatsApp Support Number">
                  <Input
                    type="tel"
                    prefixSlot="+92"
                    value={whatsappNumber}
                    onChange={(e) => setDraftWhatsapp(e.target.value)}
                    className="tabular-nums"
                  />
                </FormField>
                <FormField label="Branch Address">
                  <Input
                    type="text"
                    value={address}
                    onChange={(e) => setDraftAddress(e.target.value)}
                  />
                </FormField>
                <FormField label="Default Registration Fee">
                  <Input
                    type="number"
                    min="0"
                    step="100"
                    prefixSlot="Rs."
                    value={defaultRegFee}
                    onChange={(e) => setDraftRegFee(e.target.value)}
                    className="tabular-nums"
                  />
                </FormField>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={saveBranchMutation.isPending}
                >
                  {saveBranchMutation.isPending
                    ? "Saving..."
                    : "Save Schedule & Settings"}
                </Button>
              </div>
            </Card>
          </form>
        )}

        <section className="flex flex-col gap-5">
          <Card padding="md" className="flex flex-col gap-4">
            <h2 className="text-[15px] font-semibold text-on-surface pb-3 border-b border-outline-variant">
              Post New Announcement
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setStatusMessage(null);
                publishMutation.mutate();
              }}
              className="flex flex-col gap-3.5"
            >
              <FormField label="Notice Title *">
                <Input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="e.g., New Treadmills Installed"
                />
              </FormField>
              <FormField label="Message *">
                <Textarea
                  rows={3}
                  required
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Write a clear notice for gym members and reception staff..."
                />
              </FormField>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select
                  ariaLabel="Target audience"
                  value={targetAudience}
                  onValueChange={(v) =>
                    setTargetAudience(v as AnnouncementItem["targetAudience"])
                  }
                  options={AUDIENCE_OPTIONS}
                  searchable={false}
                  className="w-full sm:w-48"
                />
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="w-4 h-4 rounded border-outline-variant text-primary"
                  />
                  <span className="text-[12px] font-semibold text-on-surface">
                    Pin to Dashboard Banner
                  </span>
                </label>
              </div>
              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={publishMutation.isPending}
                >
                  {publishMutation.isPending
                    ? "Publishing..."
                    : "Publish Announcement"}
                </Button>
              </div>
            </form>
          </Card>

          <div className="flex flex-col gap-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Active Notices ({announcements.length})
            </h3>
            {announcementsQuery.isLoading ? (
              <CardListSkeleton rows={3} />
            ) : (
              announcements.map((a) => (
                <Card
                  key={a.id}
                  padding="kpi"
                  className={`flex flex-col gap-1 ${
                    a.isPinned ? "border-warning/60" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {a.isPinned && <StatusPill variant="warning">Pinned</StatusPill>}
                      <span className="text-[11px] font-medium text-on-surface-variant">
                        {a.targetAudience} · {formatShortDate(a.createdAt)}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={togglePinMutation.isPending}
                      onClick={() => togglePinMutation.mutate(a)}
                    >
                      {a.isPinned ? "Unpin" : "Pin Notice"}
                    </Button>
                  </div>
                  <h4 className="text-[14px] font-semibold text-on-surface">
                    {a.title}
                  </h4>
                  <p className="text-[13px] text-on-surface-variant">{a.body}</p>
                </Card>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
}
