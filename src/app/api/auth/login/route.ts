import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@/app/generated/prisma/client";
import {
  listUserMemberships,
  normalizePermissions,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  password: z.string().min(1, "Password is required."),
  portalType: z.enum(["staff", "member"]).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, loginSchema);
    if (!body.ok) return body.response;

    const email = body.data.email.toLowerCase();
    const { password, portalType } = body.data;

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { isActive: true, tenant: { isActive: true } },
          orderBy: { createdAt: "asc" },
          include: {
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true,
                onboardingCompleted: true,
                isActive: true,
              },
            },
            branch: {
              select: { id: true, name: true, code: true, city: true },
            },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.emailVerified && isEmailConfigured()) {
      return NextResponse.json(
        {
          error: "Please verify your email address before signing in.",
          code: "EMAIL_NOT_VERIFIED",
          email: user.email,
        },
        { status: 403 }
      );
    }

    if (user.memberships.length === 0) {
      return NextResponse.json(
        { error: "No active gym workspace or membership is linked to this account." },
        { status: 403 }
      );
    }

    const staffMemberships = user.memberships.filter(
      (m) => m.role !== UserRole.MEMBER
    );
    const memberMemberships = user.memberships.filter(
      (m) => m.role === UserRole.MEMBER && m.memberId
    );

    let matching = user.memberships;
    if (portalType === "staff") {
      if (staffMemberships.length === 0) {
        return NextResponse.json(
          { error: "Member accounts must sign in via Member." },
          { status: 403 }
        );
      }
      matching = staffMemberships;
    } else if (portalType === "member") {
      if (memberMemberships.length === 0) {
        return NextResponse.json(
          { error: "Staff accounts must sign in via Gym." },
          { status: 403 }
        );
      }
      matching = memberMemberships;
    }

    const active = matching[0];
    const allMemberships = await listUserMemberships(user.id);
    const matchingIds = new Set(matching.map((m) => m.id));
    const matchingSummaries = allMemberships.filter((m) =>
      matchingIds.has(m.membershipId)
    );

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await signSessionToken({
      sub: user.id,
      membershipId: active.id,
      tenantId: active.tenantId,
      branchId: active.branchId,
      role: active.role,
      memberId: active.memberId,
      employeeId: active.employeeId,
      mustChangePassword: user.mustChangePassword,
      email: user.email,
      name: user.name,
    });

    const response = NextResponse.json({
      token,
      mustChangePassword: user.mustChangePassword,
      requiresWorkspaceSelect: matching.length > 1,
      availableWorkspaces: matchingSummaries,
      allMemberships,
      user: {
        id: user.id,
        membershipId: active.id,
        tenantId: active.tenantId,
        branchId: active.branchId,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: active.role,
        shiftAccess: active.shiftAccess,
        permissions: normalizePermissions(active.permissions, active.role),
        mustChangePassword: user.mustChangePassword,
        memberId: active.memberId,
        employeeId: active.employeeId,
        tenant: active.tenant,
        branch: active.branch,
      },
    });

    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
