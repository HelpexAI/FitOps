import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { VerificationPurpose } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const OTP_TTL_MINUTES = 15;

export function hashOtpCode(code: string): string {
  return createHash("sha256").update(code.trim()).digest("hex");
}

export async function issueVerificationOtp(
  email: string,
  purpose: VerificationPurpose,
  userId?: string | null
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const code = String(randomInt(100000, 999999));
  const codeHash = hashOtpCode(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await prisma.$transaction([
    prisma.verificationToken.updateMany({
      where: {
        email: normalizedEmail,
        purpose,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    }),
    prisma.verificationToken.create({
      data: {
        email: normalizedEmail,
        userId: userId ?? null,
        purpose,
        codeHash,
        expiresAt,
      },
    }),
  ]);

  return code;
}

export async function verifyAndConsumeOtp(
  email: string,
  purpose: VerificationPurpose,
  code: string
): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  const now = new Date();

  const token = await prisma.verificationToken.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!token) return false;

  const expected = Buffer.from(token.codeHash, "hex");
  const actual = Buffer.from(hashOtpCode(code), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return false;
  }

  await prisma.verificationToken.update({
    where: { id: token.id },
    data: { consumedAt: now },
  });

  return true;
}
