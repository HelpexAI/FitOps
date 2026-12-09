import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@/app/generated/prisma/client";
import {
  generateTemporaryPassword,
  hashPassword,
  PERMISSION_KEYS,
  requirePermission,
  ROLE_DEFAULT_PERMISSIONS,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { sendWelcomeEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const permissionsSchema = z.object(
  Object.fromEntries(
    PERMISSION_KEYS.map((k) => [k, z.boolean().optional()])
  ) as Record<(typeof PERMISSION_KEYS)[number], z.ZodOptional<z.ZodBoolean>>
);

const createStaffSchema = z.object({
  branchId: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Full name is required.").max(120),
  email: z.string().trim().email("Valid login email is required."),
  phone: z.string().trim().max(30).optional().nullable(),
  role: z.enum(["OWNER", "MANAGER", "RECEPTIONIST", "TRAINER"]),
  shiftAccess: z.string().trim().max(80).optional().nullable(),
  permissions: permissionsSchema.optional(),
  temporaryPassword: z.string().min(8).max(128).optional(),
});

const updateStaffSchema = z.object({
  id: z.string().min(1, "Staff user id is required."),
  branchId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  role: z.enum(["OWNER", "MANAGER", "RECEPTIONIST", "TRAINER"]).optional(),
  shiftAccess: z.string().trim().max(80).optional().nullable(),
  permissions: permissionsSchema.optional(),
  isActive: z.boolean().optional(),
  resetPassword: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission("manageStaff", { requestedBranchId });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;

    const staff = await prisma.user.findMany({
      where: {
        tenantId,
        role: { not: UserRole.MEMBER },
        OR: [{ branchId }, { role: UserRole.OWNER, branchId: null }],
      },
      orderBy: [{ createdAt: "asc" }],
      select: {
        id: true,
        tenantId: true,
        branchId: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shiftAccess: true,
        permissions: true,
        mustChangePassword: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ staff });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createStaffSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("manageStaff", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user: actor, tenantId, branchId } = auth.ctx;

    if (data.role === "OWNER" && actor.role !== UserRole.OWNER) {
      return NextResponse.json(
        { error: "Only an Owner can create another Owner account." },
        { status: 403 }
      );
    }

    const email = data.email.toLowerCase();
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A user with this login email already exists." },
        { status: 409 }
      );
    }

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      include: { tenant: { select: { name: true } } },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }

    const tempPassword = data.temporaryPassword ?? generateTemporaryPassword(12);
    const mergedPermissions = {
      ...ROLE_DEFAULT_PERMISSIONS[data.role as UserRole],
      ...(data.permissions ?? {}),
    };

    const created = await prisma.user.create({
      data: {
        tenantId,
        branchId,
        name: data.name,
        email,
        phone: data.phone?.trim() || null,
        passwordHash: hashPassword(tempPassword),
        role: data.role as UserRole,
        shiftAccess: data.shiftAccess?.trim() || null,
        permissions: mergedPermissions,
        mustChangePassword: true,
      },
      select: {
        id: true,
        tenantId: true,
        branchId: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shiftAccess: true,
        permissions: true,
        mustChangePassword: true,
        isActive: true,
        createdAt: true,
      },
    });

    const emailDelivery = await sendWelcomeEmail({
      to: created.email,
      recipientName: created.name,
      gymName: branch.tenant.name,
      branchName: branch.name,
      temporaryPassword: tempPassword,
      roleLabel: "Staff Account",
    });

    return NextResponse.json(
      { staff: created, emailDelivery },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await parseJsonBody(request, updateStaffSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("manageStaff", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user: actor, tenantId, branchId } = auth.ctx;

    const target = await prisma.user.findFirst({
      where: {
        id: data.id,
        tenantId,
        role: { not: UserRole.MEMBER },
        OR: [{ branchId }, { role: UserRole.OWNER, branchId: null }],
      },
      include: {
        tenant: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });

    if (!target) {
      return NextResponse.json(
        { error: "Staff account not found." },
        { status: 404 }
      );
    }

    if (data.role === "OWNER" && actor.role !== UserRole.OWNER) {
      return NextResponse.json(
        { error: "Only an Owner can assign the Owner role." },
        { status: 403 }
      );
    }

    if (target.id === actor.id && data.isActive === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account." },
        { status: 400 }
      );
    }

    const nextRole = (data.role as UserRole | undefined) ?? target.role;
    const nextPermissions = data.permissions
      ? {
          ...(typeof target.permissions === "object" && target.permissions
            ? target.permissions
            : ROLE_DEFAULT_PERMISSIONS[nextRole]),
          ...data.permissions,
        }
      : undefined;

    let tempPassword: string | null = null;
    if (data.resetPassword) {
      tempPassword = generateTemporaryPassword(12);
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined
          ? { phone: data.phone?.trim() || null }
          : {}),
        ...(data.role !== undefined ? { role: nextRole } : {}),
        ...(data.shiftAccess !== undefined
          ? { shiftAccess: data.shiftAccess?.trim() || null }
          : {}),
        ...(nextPermissions !== undefined
          ? { permissions: nextPermissions }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(tempPassword
          ? {
              passwordHash: hashPassword(tempPassword),
              mustChangePassword: true,
            }
          : {}),
      },
      select: {
        id: true,
        tenantId: true,
        branchId: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shiftAccess: true,
        permissions: true,
        mustChangePassword: true,
        isActive: true,
        updatedAt: true,
      },
    });

    let emailDelivery = null;
    if (tempPassword) {
      emailDelivery = await sendWelcomeEmail({
        to: updated.email,
        recipientName: updated.name,
        gymName: target.tenant.name,
        branchName: target.branch?.name ?? "All Branches",
        temporaryPassword: tempPassword,
        roleLabel: "Staff Account",
      });
    }

    return NextResponse.json({ staff: updated, emailDelivery });
  } catch (error) {
    return handleApiError(error);
  }
}
