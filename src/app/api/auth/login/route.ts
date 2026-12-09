import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@/app/generated/prisma/client";
import {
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
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            onboardingCompleted: true,
            isActive: true,
          },
        },
        branch: { select: { id: true, name: true, code: true, city: true } },
      },
    });

    if (!user || !user.isActive || !user.tenant.isActive) {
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

    if (portalType === "staff" && user.role === UserRole.MEMBER) {
      return NextResponse.json(
        { error: "Member accounts must sign in via Member Portal Login." },
        { status: 403 }
      );
    }

    if (portalType === "member" && user.role !== UserRole.MEMBER) {
      return NextResponse.json(
        { error: "Staff accounts must sign in via Staff / Owner Login." },
        { status: 403 }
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

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await signSessionToken({
      sub: user.id,
      tenantId: user.tenantId,
      branchId: user.branchId,
      role: user.role,
      memberId: user.memberId,
      mustChangePassword: user.mustChangePassword,
      email: user.email,
      name: user.name,
    });

    const response = NextResponse.json({
      token,
      mustChangePassword: user.mustChangePassword,
      user: {
        id: user.id,
        tenantId: user.tenantId,
        branchId: user.branchId,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        shiftAccess: user.shiftAccess,
        permissions: user.permissions,
        mustChangePassword: user.mustChangePassword,
        memberId: user.memberId,
        tenant: user.tenant,
        branch: user.branch,
      },
    });

    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
