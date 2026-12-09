import { NextResponse } from "next/server";
import { z } from "zod";
import { VerificationPurpose } from "@/app/generated/prisma/client";
import { hashPassword } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured } from "@/lib/email";
import { verifyAndConsumeOtp } from "@/lib/otp";
import { prisma } from "@/lib/prisma";

const resetSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  otp: z.string().trim().optional(),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters long.")
    .max(128),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, resetSchema);
    if (!body.ok) return body.response;

    const email = body.data.email.toLowerCase();
    const { otp, newPassword } = body.data;

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "No active account found for that email address." },
        { status: 404 }
      );
    }

    if (isEmailConfigured()) {
      if (!otp || !/^\d{6}$/.test(otp)) {
        return NextResponse.json(
          { error: "Please enter the 6-digit verification code sent to your email." },
          { status: 400 }
        );
      }

      const validOtp = await verifyAndConsumeOtp(
        email,
        VerificationPurpose.PASSWORD_RESET,
        otp
      );
      if (!validOtp) {
        return NextResponse.json(
          { error: "Invalid or expired verification code." },
          { status: 400 }
        );
      }
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: hashPassword(newPassword),
          mustChangePassword: false,
          emailVerified: true,
        },
      }),
      prisma.verificationToken.updateMany({
        where: {
          email,
          purpose: VerificationPurpose.PASSWORD_RESET,
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      }),
    ]);

    return NextResponse.json({
      success: true,
      message: "Password reset successfully. You can now sign in.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
