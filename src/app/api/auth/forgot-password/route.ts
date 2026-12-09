import { NextResponse } from "next/server";
import { z } from "zod";
import { VerificationPurpose } from "@/app/generated/prisma/client";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured, sendOtpEmail } from "@/lib/email";
import { issueVerificationOtp } from "@/lib/otp";
import { prisma } from "@/lib/prisma";

const forgotSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, forgotSchema);
    if (!body.ok) return body.response;

    const email = body.data.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, isActive: true },
    });

    const emailConfigured = isEmailConfigured();

    if (!emailConfigured) {
      if (!user || !user.isActive) {
        return NextResponse.json(
          { error: "No active account found for that email address." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        requiresOtp: false,
        emailSkipped: true,
        email,
        message: "Email verification skipped (no email provider configured). You can set a new password now.",
      });
    }

    if (user && user.isActive) {
      const otpCode = await issueVerificationOtp(
        email,
        VerificationPurpose.PASSWORD_RESET,
        user.id
      );
      await sendOtpEmail({
        to: email,
        recipientName: user.name,
        otpCode,
        purpose: "PASSWORD_RESET",
      });
    }

    return NextResponse.json({
      requiresOtp: true,
      email,
      message:
        "If an account exists for that email, a 6-digit verification code has been sent.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
