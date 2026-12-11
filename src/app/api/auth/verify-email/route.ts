import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole, VerificationPurpose } from "@/app/generated/prisma/client";
import { setSessionCookie, signSessionToken } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured } from "@/lib/email";
import { verifyAndConsumeOtp } from "@/lib/otp";
import { prisma } from "@/lib/prisma";

const verifySchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, verifySchema);
    if (!body.ok) return body.response;

    const email = body.data.email.toLowerCase();
    const { otp } = body.data;

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { isActive: true, tenant: { isActive: true } },
          orderBy: { createdAt: "desc" },
          include: {
            tenant: {
              select: { id: true, onboardingCompleted: true, isActive: true },
            },
          },
        },
      },
    });

    if (!user || !user.isActive || user.memberships.length === 0) {
      return NextResponse.json(
        { error: "No active account found for this email." },
        { status: 404 }
      );
    }

    if (!user.emailVerified && isEmailConfigured()) {
      const ok = await verifyAndConsumeOtp(
        email,
        VerificationPurpose.REGISTER_VERIFY,
        otp
      );
      if (!ok) {
        return NextResponse.json(
          { error: "Invalid or expired verification code." },
          { status: 400 }
        );
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      });
    } else if (!user.emailVerified) {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      });
    }

    const active =
      user.memberships.find((m) => m.role === UserRole.OWNER) ??
      user.memberships[0];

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

    const redirectTo =
      active.role === UserRole.MEMBER
        ? "/portal"
        : active.tenant.onboardingCompleted
          ? "/dashboard"
          : "/onboarding";

    const response = NextResponse.json({
      verified: true,
      onboardingCompleted: active.tenant.onboardingCompleted,
      redirectTo,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: active.role,
      },
    });

    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
