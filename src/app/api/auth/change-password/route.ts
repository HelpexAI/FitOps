import { NextResponse } from "next/server";
import { z } from "zod";
import {
  hashPassword,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters long.")
    .max(128),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth({ allowMustChangePassword: true });
    if (!auth.ok) return auth.response;

    const body = await parseJsonBody(request, changePasswordSchema);
    if (!body.ok) return body.response;

    const { currentPassword, newPassword } = body.data;
    const { user } = auth.ctx;

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, passwordHash: true, mustChangePassword: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (!dbUser.mustChangePassword && !currentPassword) {
      return NextResponse.json(
        { error: "Current password is required." },
        { status: 400 }
      );
    }

    if (currentPassword) {
      const matchesCurrent = verifyPassword(currentPassword, dbUser.passwordHash);
      if (!matchesCurrent) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 401 }
        );
      }
      if (currentPassword === newPassword) {
        return NextResponse.json(
          { error: "New password must differ from current password." },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hashPassword(newPassword),
        mustChangePassword: false,
      },
      select: {
        id: true,
        name: true,
        email: true,
        mustChangePassword: true,
      },
    });

    const token = await signSessionToken({
      sub: updated.id,
      membershipId: user.membershipId,
      tenantId: user.tenantId,
      branchId: user.branchId,
      role: user.role,
      memberId: user.memberId,
      employeeId: user.employeeId,
      mustChangePassword: false,
      email: updated.email,
      name: updated.name,
    });

    const response = NextResponse.json({
      success: true,
      mustChangePassword: false,
      token,
      user: {
        ...updated,
        membershipId: user.membershipId,
        tenantId: user.tenantId,
        branchId: user.branchId,
        role: user.role,
        memberId: user.memberId,
      },
    });

    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
