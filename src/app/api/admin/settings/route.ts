import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { isEmailConfigured } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/super-admin-auth";

const updateSettingsSchema = z.object({
  section: z.enum(["platform", "account"]),
  // platform fields
  platformName: z.string().trim().min(2).max(80).optional(),
  allowNewRegistrations: z.boolean().optional(),
  defaultRegFee: z.coerce.number().int().min(0).optional(),
  supportWhatsApp: z.string().trim().max(30).optional().nullable(),
  // account fields
  name: z.string().trim().min(2).max(100).optional(),
  username: z.string().trim().min(3).max(60).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function GET() {
  try {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return auth.response;

    const platform = await prisma.platformSetting.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        platformName: "FitOps",
        allowNewRegistrations: true,
        defaultRegFee: 2000,
      },
    });

    return NextResponse.json({
      admin: auth.admin,
      platform,
      emailConfigured: isEmailConfigured(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await parseJsonBody(request, updateSettingsSchema);
    if (!body.ok) return body.response;

    const auth = await requireSuperAdmin();
    if (!auth.ok) return auth.response;

    const data = body.data;

    if (data.section === "platform") {
      const platform = await prisma.platformSetting.upsert({
        where: { id: "default" },
        update: {
          ...(data.platformName !== undefined
            ? { platformName: data.platformName }
            : {}),
          ...(data.allowNewRegistrations !== undefined
            ? { allowNewRegistrations: data.allowNewRegistrations }
            : {}),
          ...(data.defaultRegFee !== undefined
            ? { defaultRegFee: data.defaultRegFee }
            : {}),
          ...(data.supportWhatsApp !== undefined
            ? { supportWhatsApp: data.supportWhatsApp || null }
            : {}),
        },
        create: {
          id: "default",
          platformName: data.platformName ?? "FitOps",
          allowNewRegistrations: data.allowNewRegistrations ?? true,
          defaultRegFee: data.defaultRegFee ?? 2000,
          supportWhatsApp: data.supportWhatsApp || null,
        },
      });

      return NextResponse.json({ platform });
    }

    const adminRecord = await prisma.superAdmin.findUnique({
      where: { id: auth.admin.id },
    });
    if (!adminRecord) {
      return NextResponse.json(
        { error: "Super admin account not found." },
        { status: 404 }
      );
    }

    const nextUsername = data.username?.trim().toLowerCase();
    if (nextUsername && nextUsername !== adminRecord.username) {
      const taken = await prisma.superAdmin.findUnique({
        where: { username: nextUsername },
        select: { id: true },
      });
      if (taken) {
        return NextResponse.json(
          { error: "Username is already taken." },
          { status: 409 }
        );
      }
    }

    let nextPasswordHash: string | undefined;
    if (data.newPassword) {
      if (
        !data.currentPassword ||
        !verifyPassword(data.currentPassword, adminRecord.passwordHash)
      ) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
      nextPasswordHash = hashPassword(data.newPassword);
    }

    const updatedAdmin = await prisma.superAdmin.update({
      where: { id: adminRecord.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(nextUsername !== undefined ? { username: nextUsername } : {}),
        ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      },
      select: {
        id: true,
        username: true,
        name: true,
        lastLoginAt: true,
      },
    });

    return NextResponse.json({ admin: updatedAdmin });
  } catch (error) {
    return handleApiError(error);
  }
}
