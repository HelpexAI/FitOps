import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole, VerificationPurpose } from "@/app/generated/prisma/client";
import {
  hashPassword,
  ROLE_DEFAULT_PERMISSIONS,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured, sendOtpEmail } from "@/lib/email";
import { issueVerificationOtp } from "@/lib/otp";
import { prisma } from "@/lib/prisma";

const registerSchema = z.object({
  ownerName: z.string().trim().min(2, "Full name is required.").max(120),
  gymName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email("Valid email is required."),
  phone: z.string().trim().max(30).optional(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128),
});

function buildSlugBase(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.slice(0, 36) || "gym";
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, registerSchema);
    if (!body.ok) return body.response;

    const { ownerName, gymName, password } = body.data;
    const email = body.data.email.toLowerCase();
    const phone = body.data.phone?.trim() || "0300-0000000";
    const resolvedGymName = gymName?.trim() || `${ownerName}'s Gym`;

    const existingUser = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          select: { id: true, role: true },
        },
      },
    });

    // Keep email unique ONLY for Gym Owners: reject if this email already owns a gym
    if (existingUser?.memberships.some((m) => m.role === UserRole.OWNER)) {
      return NextResponse.json(
        { error: "A Gym Owner account with this email already exists." },
        { status: 409 }
      );
    }

    // If the email already exists as a Member or Employee, verify their existing password before linking an Owner workspace
    if (existingUser && !verifyPassword(password, existingUser.passwordHash)) {
      return NextResponse.json(
        {
          error:
            "This email is already used for a Member or Employee login. Enter your existing FitOps password to register a Gym Owner workspace with this email.",
        },
        { status: 409 }
      );
    }

    const platform = await prisma.platformSetting.findUnique({
      where: { id: "default" },
      select: { allowNewRegistrations: true, defaultRegFee: true },
    });

    if (platform && !platform.allowNewRegistrations) {
      return NextResponse.json(
        {
          error:
            "New gym registrations are currently paused by the platform administrator.",
        },
        { status: 403 }
      );
    }

    const emailRequired = isEmailConfigured() && !existingUser?.emailVerified;
    const slug = `${buildSlugBase(resolvedGymName)}-${randomInt(1000, 9999)}`;

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: resolvedGymName,
          slug,
          ownerName,
          email,
          phone,
          planTier: "FREE",
          onboardingCompleted: false,
          isActive: true,
        },
      });

      const branch = await tx.branch.create({
        data: {
          tenantId: tenant.id,
          name: "Main",
          code: "HQ-01",
          city: "Islamabad",
          address: "Update branch address during setup",
          phone,
          whatsappNumber: phone,
          defaultRegFee: platform?.defaultRegFee ?? 2000,
          enforceGenderShifts: true,
          weeklyTimings: {
            timezone: "Asia/Karachi",
            enforceGenderShifts: true,
            mondayToSaturday: {
              morning: {
                label: "Morning Slot",
                start: "10:00",
                end: "16:00",
                policy: "LADIES_ONLY",
              },
              evening: {
                label: "Evening Slot",
                start: "16:00",
                end: "23:00",
                policy: "GENTS_ONLY",
              },
            },
            sunday: {
              status: "CLOSED",
              note: "Weekly maintenance and deep cleaning",
            },
          },
        },
      });

      const user = existingUser
        ? await tx.user.update({
            where: { id: existingUser.id },
            data: {
              mustChangePassword: false,
              ...(body.data.phone?.trim()
                ? { phone: body.data.phone.trim() }
                : {}),
            },
          })
        : await tx.user.create({
            data: {
              name: ownerName,
              email,
              phone: body.data.phone?.trim() || null,
              passwordHash: hashPassword(password),
              mustChangePassword: false,
              emailVerified: !emailRequired,
              isActive: true,
            },
          });

      const membership = await tx.tenantMembership.create({
        data: {
          userId: user.id,
          tenantId: tenant.id,
          branchId: branch.id,
          role: UserRole.OWNER,
          shiftAccess: "All Branches",
          permissions: ROLE_DEFAULT_PERMISSIONS.OWNER,
          isActive: true,
        },
      });

      return { tenant, branch, user, membership };
    });

    if (emailRequired) {
      const otpCode = await issueVerificationOtp(
        email,
        VerificationPurpose.REGISTER_VERIFY,
        created.user.id
      );
      await sendOtpEmail({
        to: email,
        recipientName: ownerName,
        otpCode,
        purpose: "REGISTER_VERIFY",
      });

      return NextResponse.json(
        {
          requiresEmailVerification: true,
          onboardingCompleted: false,
          email,
          message: "Verification code sent to your email address.",
        },
        { status: 201 }
      );
    }

    const token = await signSessionToken({
      sub: created.user.id,
      membershipId: created.membership.id,
      tenantId: created.tenant.id,
      branchId: created.branch.id,
      role: UserRole.OWNER,
      memberId: null,
      employeeId: null,
      mustChangePassword: false,
      email: created.user.email,
      name: created.user.name,
    });

    const response = NextResponse.json(
      {
        requiresEmailVerification: false,
        onboardingCompleted: false,
        redirectTo: "/onboarding",
        user: {
          id: created.user.id,
          name: created.user.name,
          email: created.user.email,
          role: UserRole.OWNER,
        },
      },
      { status: 201 }
    );

    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
