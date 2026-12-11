import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@/app/generated/prisma/client";
import {
  getSessionClaims,
  normalizePermissions,
  setSessionCookie,
  signSessionToken,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const switchSchema = z.object({
  membershipId: z.string().min(1, "Workspace membership id is required."),
});

export async function POST(request: Request) {
  try {
    const claims = await getSessionClaims();
    if (!claims) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await parseJsonBody(request, switchSchema);
    if (!body.ok) return body.response;

    const target = await prisma.tenantMembership.findFirst({
      where: {
        id: body.data.membershipId,
        userId: claims.sub,
        isActive: true,
        tenant: { isActive: true },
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
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            onboardingCompleted: true,
          },
        },
        branch: {
          select: { id: true, name: true, code: true, city: true },
        },
      },
    });

    if (!target || !target.user.isActive) {
      return NextResponse.json(
        { error: "Workspace or gym membership not found." },
        { status: 404 }
      );
    }

    const token = await signSessionToken({
      sub: target.user.id,
      membershipId: target.id,
      tenantId: target.tenantId,
      branchId: target.branchId,
      role: target.role,
      memberId: target.memberId,
      employeeId: target.employeeId,
      mustChangePassword: target.user.mustChangePassword,
      email: target.user.email,
      name: target.user.name,
    });

    const redirectTo =
      target.role === UserRole.MEMBER
        ? "/portal"
        : target.tenant.onboardingCompleted
          ? "/dashboard"
          : "/onboarding";

    const response = NextResponse.json({
      token,
      redirectTo,
      user: {
        id: target.user.id,
        membershipId: target.id,
        tenantId: target.tenantId,
        branchId: target.branchId,
        name: target.user.name,
        email: target.user.email,
        phone: target.user.phone,
        role: target.role,
        shiftAccess: target.shiftAccess,
        permissions: normalizePermissions(target.permissions, target.role),
        mustChangePassword: target.user.mustChangePassword,
        memberId: target.memberId,
        employeeId: target.employeeId,
        tenant: target.tenant,
        branch: target.branch,
      },
    });

    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
