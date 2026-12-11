import { NextResponse } from "next/server";
import { z } from "zod";
import { EmployeeType, UserRole } from "@/app/generated/prisma/client";
import {
  generateTemporaryPassword,
  hashPassword,
  PERMISSION_KEYS,
  requirePermission,
  ROLE_DEFAULT_PERMISSIONS,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { sendWelcomeEmail, sendWorkspaceLinkedEmail } from "@/lib/email";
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
  id: z.string().min(1, "Staff membership id is required."),
  branchId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  role: z.enum(["OWNER", "MANAGER", "RECEPTIONIST", "TRAINER"]).optional(),
  shiftAccess: z.string().trim().max(80).optional().nullable(),
  permissions: permissionsSchema.optional(),
  isActive: z.boolean().optional(),
  resetPassword: z.boolean().optional(),
});

function formatStaffRow(m: {
  id: string;
  userId: string;
  tenantId: string;
  branchId: string | null;
  role: UserRole;
  shiftAccess: string | null;
  permissions: unknown;
  isActive: boolean;
  createdAt: Date;
  user: {
    name: string;
    email: string;
    phone: string | null;
    mustChangePassword: boolean;
    lastLoginAt: Date | null;
  };
}) {
  return {
    id: m.id,
    userId: m.userId,
    tenantId: m.tenantId,
    branchId: m.branchId,
    name: m.user.name,
    email: m.user.email,
    phone: m.user.phone,
    role: m.role,
    shiftAccess: m.shiftAccess,
    permissions: m.permissions,
    mustChangePassword: m.user.mustChangePassword,
    isActive: m.isActive,
    lastLoginAt: m.user.lastLoginAt,
    createdAt: m.createdAt,
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission("manageStaff", { requestedBranchId });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;

    const memberships = await prisma.tenantMembership.findMany({
      where: {
        tenantId,
        role: { not: UserRole.MEMBER },
        OR: [{ branchId }, { role: UserRole.OWNER, branchId: null }],
      },
      orderBy: [{ createdAt: "asc" }],
      include: {
        user: {
          select: {
            name: true,
            email: true,
            phone: true,
            mustChangePassword: true,
            lastLoginAt: true,
          },
        },
      },
    });

    return NextResponse.json({ staff: memberships.map(formatStaffRow) });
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
      include: {
        memberships: {
          where: { tenantId, role: { not: UserRole.MEMBER } },
          select: { id: true },
        },
      },
    });

    if (existing && existing.memberships.length > 0) {
      return NextResponse.json(
        { error: "A user with this login email already exists in this gym." },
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

    const tempPassword = existing
      ? null
      : (data.temporaryPassword ?? generateTemporaryPassword(12));
    const mergedPermissions = {
      ...ROLE_DEFAULT_PERMISSIONS[data.role as UserRole],
      ...(data.permissions ?? {}),
    };

    const created = await prisma.$transaction(async (tx) => {
      let employeeId: string | null = null;
      if (data.role !== "OWNER") {
        const emp = await tx.employee.create({
          data: {
            tenantId,
            branchId,
            name: data.name,
            phone: data.phone?.trim() || null,
            email,
            employeeType: data.role as EmployeeType,
            shiftAccess: data.shiftAccess?.trim() || null,
            isActive: true,
          },
        });
        employeeId = emp.id;
      }

      const userRecord = existing
        ? existing
        : await tx.user.create({
            data: {
              name: data.name,
              email,
              phone: data.phone?.trim() || null,
              passwordHash: hashPassword(tempPassword!),
              mustChangePassword: true,
              emailVerified: true,
              isActive: true,
            },
          });

      return tx.tenantMembership.create({
        data: {
          userId: userRecord.id,
          tenantId,
          branchId,
          role: data.role as UserRole,
          shiftAccess: data.shiftAccess?.trim() || null,
          permissions: mergedPermissions,
          isActive: true,
          employeeId,
        },
        include: {
          user: {
            select: {
              name: true,
              email: true,
              phone: true,
              mustChangePassword: true,
              lastLoginAt: true,
            },
          },
        },
      });
    });

    const emailDelivery = existing
      ? await sendWorkspaceLinkedEmail({
          to: created.user.email,
          recipientName: created.user.name,
          gymName: branch.tenant.name,
          branchName: branch.name,
          roleLabel: "Employee Account",
        })
      : await sendWelcomeEmail({
          to: created.user.email,
          recipientName: created.user.name,
          gymName: branch.tenant.name,
          branchName: branch.name,
          temporaryPassword: tempPassword!,
          roleLabel: "Staff Account",
        });

    return NextResponse.json(
      { staff: formatStaffRow(created), emailDelivery },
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

    const target = await prisma.tenantMembership.findFirst({
      where: {
        OR: [{ id: data.id }, { userId: data.id }],
        tenantId,
        role: { not: UserRole.MEMBER },
        AND: [{ OR: [{ branchId }, { role: UserRole.OWNER, branchId: null }] }],
      },
      include: {
        tenant: { select: { name: true } },
        branch: { select: { name: true } },
        user: { select: { id: true, name: true, email: true, phone: true } },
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

    if (target.userId === actor.id && data.isActive === false) {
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

    const updated = await prisma.$transaction(async (tx) => {
      if (data.name !== undefined || data.phone !== undefined || tempPassword) {
        await tx.user.update({
          where: { id: target.userId },
          data: {
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.phone !== undefined
              ? { phone: data.phone?.trim() || null }
              : {}),
            ...(tempPassword
              ? {
                  passwordHash: hashPassword(tempPassword),
                  mustChangePassword: true,
                }
              : {}),
          },
        });
      }

      if (target.employeeId) {
        await tx.employee.update({
          where: { id: target.employeeId },
          data: {
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.phone !== undefined
              ? { phone: data.phone?.trim() || null }
              : {}),
            ...(data.role !== undefined && data.role !== "OWNER"
              ? { employeeType: data.role as EmployeeType }
              : {}),
            ...(data.shiftAccess !== undefined
              ? { shiftAccess: data.shiftAccess?.trim() || null }
              : {}),
            ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          },
        });
      }

      return tx.tenantMembership.update({
        where: { id: target.id },
        data: {
          ...(data.role !== undefined ? { role: nextRole } : {}),
          ...(data.shiftAccess !== undefined
            ? { shiftAccess: data.shiftAccess?.trim() || null }
            : {}),
          ...(nextPermissions !== undefined
            ? { permissions: nextPermissions }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        include: {
          user: {
            select: {
              name: true,
              email: true,
              phone: true,
              mustChangePassword: true,
              lastLoginAt: true,
            },
          },
        },
      });
    });

    let emailDelivery = null;
    if (tempPassword) {
      emailDelivery = await sendWelcomeEmail({
        to: updated.user.email,
        recipientName: updated.user.name,
        gymName: target.tenant.name,
        branchName: target.branch?.name ?? "All Branches",
        temporaryPassword: tempPassword,
        roleLabel: "Staff Account",
      });
    }

    return NextResponse.json({
      staff: formatStaffRow(updated),
      emailDelivery,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
