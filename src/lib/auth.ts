import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { UserRole } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "fitops_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const PERMISSION_KEYS = [
  "registerMembers",
  "markAttendance",
  "collectFees",
  "editPayments",
  "logExpenses",
  "viewReports",
  "postAnnouncements",
  "manageSettings",
  "manageStaff",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type PermissionsMap = Partial<Record<PermissionKey, boolean>>;

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, PermissionsMap> = {
  OWNER: {
    registerMembers: true,
    markAttendance: true,
    collectFees: true,
    editPayments: true,
    logExpenses: true,
    viewReports: true,
    postAnnouncements: true,
    manageSettings: true,
    manageStaff: true,
  },
  MANAGER: {
    registerMembers: true,
    markAttendance: true,
    collectFees: true,
    editPayments: false,
    logExpenses: true,
    viewReports: true,
    postAnnouncements: true,
    manageSettings: true,
    manageStaff: false,
  },
  RECEPTIONIST: {
    registerMembers: true,
    markAttendance: true,
    collectFees: true,
    editPayments: false,
    logExpenses: true,
    viewReports: false,
    postAnnouncements: true,
    manageSettings: false,
    manageStaff: false,
  },
  TRAINER: {
    registerMembers: false,
    markAttendance: true,
    collectFees: false,
    editPayments: false,
    logExpenses: false,
    viewReports: false,
    postAnnouncements: false,
    manageSettings: false,
    manageStaff: false,
  },
  MEMBER: {},
};

export interface SessionPayload {
  sub: string;
  membershipId?: string | null;
  tenantId: string;
  branchId: string | null;
  role: UserRole;
  memberId: string | null;
  employeeId?: string | null;
  mustChangePassword: boolean;
  email: string;
  name: string;
}

export interface AuthenticatedUser {
  id: string;
  membershipId: string;
  tenantId: string;
  branchId: string | null;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  shiftAccess: string | null;
  permissions: PermissionsMap;
  mustChangePassword: boolean;
  isActive: boolean;
  memberId: string | null;
  employeeId: string | null;
}

export interface MembershipSummary {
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

export interface AuthContext {
  user: AuthenticatedUser;
  tenantId: string;
  branchId: string;
}

export type GuardResult =
  | { ok: true; ctx: AuthContext }
  | { ok: false; response: NextResponse };

function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ??
    "fitops-dev-fallback-secret-do-not-use-in-production-32b";
  return new TextEncoder().encode(secret);
}

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derivedBuf = scryptSync(plain, salt, 64);
  const storedBuf = Buffer.from(hexHash, "hex");
  if (derivedBuf.length !== storedBuf.length) return false;
  return timingSafeEqual(derivedBuf, storedBuf);
}

export function generateTemporaryPassword(length = 12): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = randomBytes(length);
  let password = "";
  for (let i = 0; i < length; i++) {
    password += alphabet[bytes[i] % alphabet.length];
  }
  return password;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    membershipId: payload.membershipId ?? null,
    tenantId: payload.tenantId,
    branchId: payload.branchId,
    role: payload.role,
    memberId: payload.memberId,
    employeeId: payload.employeeId ?? null,
    mustChangePassword: payload.mustChangePassword,
    email: payload.email,
    name: payload.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.sub || typeof payload.tenantId !== "string") {
      return null;
    }
    return {
      sub: payload.sub,
      membershipId:
        typeof payload.membershipId === "string" ? payload.membershipId : null,
      tenantId: payload.tenantId,
      branchId: typeof payload.branchId === "string" ? payload.branchId : null,
      role: payload.role as UserRole,
      memberId: typeof payload.memberId === "string" ? payload.memberId : null,
      employeeId:
        typeof payload.employeeId === "string" ? payload.employeeId : null,
      mustChangePassword: Boolean(payload.mustChangePassword),
      email: typeof payload.email === "string" ? payload.email : "",
      name: typeof payload.name === "string" ? payload.name : "",
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function normalizePermissions(raw: unknown, role: UserRole): PermissionsMap {
  const base: PermissionsMap = { ...ROLE_DEFAULT_PERMISSIONS[role] };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const key of PERMISSION_KEYS) {
      const val = (raw as Record<string, unknown>)[key];
      if (typeof val === "boolean") {
        base[key] = val;
      }
    }
  }
  return base;
}

export async function getSessionClaims(): Promise<SessionPayload | null> {
  const token = await extractSessionToken();
  if (!token) return null;
  return verifySessionToken(token);
}

export function hasPermission(
  user: Pick<AuthenticatedUser, "role" | "permissions">,
  permissionKey: PermissionKey
): boolean {
  if (user.role === UserRole.OWNER) return true;
  if (user.role === UserRole.MEMBER) return false;
  const explicit = user.permissions[permissionKey];
  if (typeof explicit === "boolean") return explicit;
  return Boolean(ROLE_DEFAULT_PERMISSIONS[user.role][permissionKey]);
}

async function extractSessionToken(): Promise<string | null> {
  const headerList = await headers();
  const authHeader = headerList.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function listUserMemberships(
  userId: string
): Promise<MembershipSummary[]> {
  const rows = await prisma.tenantMembership.findMany({
    where: {
      userId,
      isActive: true,
      tenant: { isActive: true },
    },
    orderBy: { createdAt: "asc" },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          onboardingCompleted: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
      member: {
        select: {
          id: true,
          memberCode: true,
        },
      },
      employee: {
        select: {
          id: true,
          employeeType: true,
        },
      },
    },
  });

  return rows.map((m) => ({
    membershipId: m.id,
    tenantId: m.tenantId,
    tenantName: m.tenant.name,
    tenantSlug: m.tenant.slug,
    onboardingCompleted: m.tenant.onboardingCompleted,
    branchId: m.branchId,
    branchName: m.branch?.name ?? null,
    branchCode: m.branch?.code ?? null,
    role: m.role,
    memberId: m.memberId,
    memberCode: m.member?.memberCode ?? null,
    employeeId: m.employeeId,
    employeeType: m.employee?.employeeType ?? null,
  }));
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const token = await extractSessionToken();
  if (!token) return null;

  const claims = await verifySessionToken(token);
  if (!claims) return null;

  const membership = claims.membershipId
    ? await prisma.tenantMembership.findUnique({
        where: { id: claims.membershipId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              mustChangePassword: true,
              isActive: true,
            },
          },
          tenant: { select: { isActive: true } },
        },
      })
    : await prisma.tenantMembership.findFirst({
        where: {
          userId: claims.sub,
          tenantId: claims.tenantId,
          role: claims.role,
          isActive: true,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              mustChangePassword: true,
              isActive: true,
            },
          },
          tenant: { select: { isActive: true } },
        },
      });

  if (
    !membership ||
    !membership.isActive ||
    !membership.user.isActive ||
    !membership.tenant.isActive ||
    membership.userId !== claims.sub ||
    membership.tenantId !== claims.tenantId
  ) {
    return null;
  }

  return {
    id: membership.user.id,
    membershipId: membership.id,
    tenantId: membership.tenantId,
    branchId: membership.branchId,
    name: membership.user.name,
    email: membership.user.email,
    phone: membership.user.phone,
    role: membership.role,
    shiftAccess: membership.shiftAccess,
    permissions: normalizePermissions(membership.permissions, membership.role),
    mustChangePassword: membership.user.mustChangePassword,
    isActive: membership.isActive,
    memberId: membership.memberId,
    employeeId: membership.employeeId,
  };
}

/**
 * Resolve the effective branchId for the authenticated user while strictly enforcing
 * tenantId and branchId isolation.
 */
export async function resolveBranchId(
  user: AuthenticatedUser,
  requestedBranchId?: string | null
): Promise<{ branchId: string } | { error: NextResponse }> {
  if (user.role !== UserRole.OWNER) {
    if (!user.branchId) {
      return {
        error: NextResponse.json(
          { error: "User is not assigned to a branch." },
          { status: 403 }
        ),
      };
    }
    if (requestedBranchId && requestedBranchId !== user.branchId) {
      return {
        error: NextResponse.json(
          { error: "Cross-branch access denied." },
          { status: 403 }
        ),
      };
    }
    return { branchId: user.branchId };
  }

  // Owners may operate on a requested branch within their tenant or default to their assigned/first branch
  const targetBranchId = requestedBranchId ?? user.branchId;
  if (targetBranchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: targetBranchId, tenantId: user.tenantId },
      select: { id: true },
    });
    if (!branch) {
      return {
        error: NextResponse.json(
          { error: "Branch not found in your tenant." },
          { status: 403 }
        ),
      };
    }
    return { branchId: branch.id };
  }

  const firstBranch = await prisma.branch.findFirst({
    where: { tenantId: user.tenantId, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (!firstBranch) {
    return {
      error: NextResponse.json(
        { error: "No active branch found for this tenant." },
        { status: 404 }
      ),
    };
  }

  return { branchId: firstBranch.id };
}

export async function requireAuth(options?: {
  allowMustChangePassword?: boolean;
  requestedBranchId?: string | null;
}): Promise<GuardResult> {
  const user = await getSessionUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (user.mustChangePassword && !options?.allowMustChangePassword) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Password change required before accessing FitOps.",
          code: "PASSWORD_CHANGE_REQUIRED",
        },
        { status: 403 }
      ),
    };
  }

  const resolved = await resolveBranchId(user, options?.requestedBranchId);
  if ("error" in resolved) {
    return { ok: false, response: resolved.error };
  }

  return {
    ok: true,
    ctx: {
      user,
      tenantId: user.tenantId,
      branchId: resolved.branchId,
    },
  };
}

/**
 * Reusable RBAC API guard supporting Owner, Branch Manager, Receptionist, and Trainer permissions.
 * Accepts a single permission key or an array of keys (any match passes).
 */
export async function requirePermission(
  permissionKey: PermissionKey | PermissionKey[],
  options?: {
    requestedBranchId?: string | null;
  }
): Promise<GuardResult> {
  const auth = await requireAuth({
    requestedBranchId: options?.requestedBranchId,
  });
  if (!auth.ok) return auth;

  const { user } = auth.ctx;
  if (user.role === UserRole.MEMBER) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Staff access required." },
        { status: 403 }
      ),
    };
  }

  const keys = Array.isArray(permissionKey) ? permissionKey : [permissionKey];
  const allowed = keys.some((k) => hasPermission(user, k));

  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Missing required permission: ${keys.join(" or ")}`,
          code: "FORBIDDEN",
        },
        { status: 403 }
      ),
    };
  }

  return auth;
}
