import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import {
  setSuperAdminCookie,
  signSuperAdminToken,
} from "@/lib/super-admin-auth";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, loginSchema);
    if (!body.ok) return body.response;

    const username = body.data.username.trim().toLowerCase();
    const { password } = body.data;

    const admin = await prisma.superAdmin.findUnique({
      where: { username },
    });

    if (!admin || !admin.isActive || !verifyPassword(password, admin.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    await prisma.superAdmin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await signSuperAdminToken({
      sub: admin.id,
      username: admin.username,
      name: admin.name,
    });

    const response = NextResponse.json({
      admin: {
        id: admin.id,
        username: admin.username,
        name: admin.name,
      },
    });

    setSuperAdminCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
