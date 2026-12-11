"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/client-api";
import { AUTH_ME_QUERY_KEY } from "@/lib/useAuthSession";
import type { BranchWeeklyTimings } from "@/lib/shift";

export const queryKeys = {
  authMe: AUTH_ME_QUERY_KEY,
  membersRoot: ["members"] as const,
  membersList: (params: Record<string, string>) =>
    ["members", "list", params] as const,
  memberDetail: (id: string) => ["members", "detail", id] as const,
  walkInsRoot: ["walk-ins"] as const,
  walkInsList: (params: Record<string, string>) =>
    ["walk-ins", "list", params] as const,
  expensesRoot: ["expenses"] as const,
  expensesList: (params: Record<string, string>) =>
    ["expenses", "list", params] as const,
  reportsRoot: ["reports"] as const,
  reportsMonthly: (params: Record<string, string>) =>
    ["reports", "monthly", params] as const,
  attendanceFeed: ["attendance", "feed"] as const,
  staff: ["staff"] as const,
  employees: ["employees"] as const,
  trainers: ["employees", "TRAINER"] as const,
  salariesRoot: ["employees", "salaries"] as const,
  salariesByMonth: (month: string) => ["employees", "salaries", month] as const,
  branchSettings: ["branch", "settings"] as const,
  announcements: ["announcements"] as const,
};

export interface MemberSummary {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  email: string | null;
  emergencyPhone?: string | null;
  gender: "MALE" | "FEMALE";
  assignedTrainer?: string | null;
  notes?: string | null;
  regFeePaid: boolean;
  status: "ACTIVE" | "EXPIRING_SOON" | "EXPIRED" | "SUSPENDED" | "INACTIVE";
  pendingBalance: number;
  latestSubscription: {
    id: string;
    packageName: string;
    startDate?: string;
    endDate: string;
    totalFee?: number;
    balanceDue: number;
  } | null;
  userAccount: {
    id: string;
    email: string;
    isActive: boolean;
  } | null;
}

export interface AttendanceLog {
  id: string;
  source: "KIOSK" | "MEMBER_PORTAL" | "MANUAL";
  status: "ALLOWED" | "DUES_WARNING" | "BLOCKED_SHIFT" | "BLOCKED_EXPIRED";
  note: string | null;
  checkedInAt: string;
  member: {
    id: string;
    memberCode: string;
    name: string;
    phone: string;
    gender: "MALE" | "FEMALE";
    status: string;
  };
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  targetAudience:
    | "ALL"
    | "MEMBERS_ONLY"
    | "STAFF_ONLY"
    | "GENTS_SHIFT"
    | "LADIES_SHIFT";
  isPinned: boolean;
  createdAt: string;
}

export interface BranchSettingsPayload {
  branch: {
    id: string;
    name: string;
    city: string;
    address: string;
    phone: string;
    whatsappNumber: string;
    defaultRegFee: number;
    enforceGenderShifts: boolean;
    weeklyTimings: BranchWeeklyTimings;
    tenant: { name: string };
  };
}

export function useMembersQuery(
  params: Record<string, string>,
  enabled = true
) {
  const qs = new URLSearchParams(params).toString();
  return useQuery({
    queryKey: queryKeys.membersList(params),
    queryFn: () =>
      apiFetch<{
        members: MemberSummary[];
        pagination: { total: number; page: number; limit: number; totalPages: number };
      }>(`/api/members${qs ? `?${qs}` : ""}`),
    enabled,
  });
}

export function useAttendanceFeedQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.attendanceFeed,
    queryFn: () =>
      apiFetch<{ attendances: AttendanceLog[]; todayCount: number }>(
        "/api/attendance/checkin"
      ),
    enabled,
  });
}

export function useAnnouncementsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.announcements,
    queryFn: () =>
      apiFetch<{ announcements: AnnouncementItem[] }>("/api/announcements"),
    enabled,
  });
}

export function useBranchSettingsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.branchSettings,
    queryFn: () => apiFetch<BranchSettingsPayload>("/api/settings/branch"),
    enabled,
  });
}

export function useInvalidateFitOpsCache() {
  const queryClient = useQueryClient();

  return {
    resetAll: () => queryClient.clear(),
    invalidateMembers: (memberId?: string) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.membersRoot });
      if (memberId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.memberDetail(memberId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsRoot });
    },
    invalidateWalkIns: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.walkInsRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsRoot });
    },
    invalidateExpenses: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.expensesRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsRoot });
    },
    invalidateAttendance: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.attendanceFeed });
      void queryClient.invalidateQueries({ queryKey: queryKeys.membersRoot });
    },
    invalidateStaff: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.staff });
      void queryClient.invalidateQueries({ queryKey: queryKeys.employees });
      void queryClient.invalidateQueries({ queryKey: queryKeys.salariesRoot });
    },
    invalidateSalaries: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.salariesRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.expensesRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsRoot });
    },
    invalidateBranchAndNotices: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branchSettings });
      void queryClient.invalidateQueries({ queryKey: queryKeys.announcements });
      void queryClient.invalidateQueries({ queryKey: queryKeys.authMe });
    },
    invalidateNotices: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.announcements });
    },
  };
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch("/api/auth/logout", { method: "POST" }),
    onSettled: () => {
      queryClient.clear();
    },
  });
}
