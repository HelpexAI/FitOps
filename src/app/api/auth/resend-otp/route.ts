import { NextResponse } from "next/server";
import { z } from "zod";
import { VerificationPurpose } from "@/app/generated/prisma/client";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured, sendOtpEmail } from "@/lib/email";
import { issueVerificationOtp } from "@/lib/otp";
import { prisma } from "@/lib/prisma";

const resendSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  purpose: z.nativeEnum(VerificationPurpose).default(VerificationPurpose.REGISTER_VERIFY),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, resendSchema);
    if (!body.ok) return body.response;

    const email = body.data.email.toLowerCase();
    const { purpose } = body.data;

    if (!isEmailConfigured()) {
      return NextResponse.json({
        skipped: true,
        sent: false,
        message: "Email verification is not required when email env is not configured.",
      });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, isActive: true },
    });

    if (user && user.isActive) {
      const otpCode = await issueVerificationOtp(email, purpose, user.id);
      await sendOtpEmail({
        to: email,
        recipientName: user.name,
        otpCode,
        purpose,
      });
    }

    return NextResponse.json({
      sent: true,
      message: "If an account exists for that email, a fresh verification code has been sent.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
