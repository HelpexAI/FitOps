"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiFetch } from "@/lib/client-api";
import type { BranchWeeklyTimings } from "@/lib/shift";

export type UserRole =
  | "OWNER"
  | "MANAGER"
  | "RECEPTIONIST"
  | "TRAINER"
  | "MEMBER";

export interface SessionUser {
  id: string;
  membershipId: string;
  tenantId: string;
  branchId: string | null;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  shiftAccess: string | null;
  permissions: Record<string, boolean | undefined>;
  mustChangePassword: boolean;
  memberId: string | null;
  employeeId?: string | null;
}

export interface WorkspaceMembershipItem {
  membershipId: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  onboardingCompleted: boolean;
  branchId: string | null;
  branchName: string | null;
  branchCode: string | null;
  role: UserRole;
  memberId: string | null;
  memberCode: string | null;
  employeeId: string | null;
  employeeType: string | null;
}

export interface SessionBranch {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  defaultRegFee: number;
  enforceGenderShifts: boolean;
  weeklyTimings: BranchWeeklyTimings;
}

export interface PortalReceipt {
  id: string;
  txnCode: string;
  type: string;
  amount: number;
  paymentMethod: string;
  description: string | null;
  createdAt: string;
}

export interface AuthMeResponse {
  user: SessionUser;
  tenant: {
    id: string;
    name: string;
    slug: string;
    planTier: string;
    onboardingCompleted?: boolean;
  } | null;
  branch: SessionBranch | null;
  member: {
    id: string;
    memberCode: string;
    name: string;
    phone: string;
    email: string | null;
    gender: "MALE" | "FEMALE";
    joiningDate: string;
    assignedTrainer: string | null;
    regFeePaid: boolean;
    regFeeAmount: number;
    status: string;
    subscriptions: Array<{
      id: string;
      packageName: string;
      startDate: string;
      endDate: string;
      totalFee: number;
      discount: number;
      paidAmount: number;
      balanceDue: number;
      promisedDueDate: string | null;
      status: string;
    }>;
  } | null;
  memberReceipts?: PortalReceipt[];
  memberships?: WorkspaceMembershipItem[];
}

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export function useAuthSession(options?: {
  requireStaff?: boolean;
  requireMember?: boolean;
  redirectOnUnauth?: boolean;
}) {
  const router = useRouter();
  const requireStaff = options?.requireStaff ?? false;
  const requireMember = options?.requireMember ?? false;
  const redirectOnUnauth = options?.redirectOnUnauth ?? true;

  const query = useQuery<AuthMeResponse, ApiError>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: () => apiFetch<AuthMeResponse>("/api/auth/me"),
    retry: false,
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (!redirectOnUnauth) return;
    if (query.error && query.error.status === 401) {
      router.replace("/login");
      return;
    }
    const me = query.data;
    if (!me) return;
    if (me.user.mustChangePassword) {
      router.replace("/login?forcePasswordChange=1");
      return;
    }
    if (requireStaff && me.user.role === "MEMBER") {
      router.replace("/portal");
      return;
    }
    if (
      requireStaff &&
      me.user.role !== "MEMBER" &&
      me.tenant &&
      me.tenant.onboardingCompleted === false &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/onboarding")
    ) {
      router.replace("/onboarding");
      return;
    }
    if (requireMember && me.user.role !== "MEMBER") {
      router.replace("/dashboard");
    }
  }, [
    query.data,
    query.error,
    redirectOnUnauth,
    requireMember,
    requireStaff,
    router,
  ]);

  return {
    data: query.data ?? null,
    loading: query.isLoading,
    error: query.error?.message ?? null,
    refresh: () => query.refetch(),
  };
}
