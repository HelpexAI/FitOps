import { NextResponse } from "next/server";
import { z } from "zod";
import { EmployeeType, UserRole } from "@/app/generated/prisma/client";
import {
  generateTemporaryPassword,
  hashPassword,
  hasPermission,
  PERMISSION_KEYS,
  requireAuth,
  requirePermission,
  ROLE_DEFAULT_PERMISSIONS,
  type PermissionsMap,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { sendWelcomeEmail, sendWorkspaceLinkedEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const permissionsSchema = z.object(
  Object.fromEntries(
    PERMISSION_KEYS.map((k) => [k, z.boolean().optional()])
  ) as Record<(typeof PERMISSION_KEYS)[number], z.ZodOptional<z.ZodBoolean>>
);

const createEmployeeSchema = z.object({
  branchId: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Full name is required.").max(120),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("Valid email address is required.")
    .optional()
    .nullable()
    .or(z.literal("")),
  employeeType: z.nativeEnum(EmployeeType).default(EmployeeType.TRAINER),
  shiftAccess: z.string().trim().max(80).optional().nullable(),
  salaryPkr: z.coerce.number().int().min(0).max(5_000_000).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
  createAccount: z.boolean().default(false),
  permissions: permissionsSchema.optional(),
});

const updateEmployeeSchema = z.object({
  id: z.string().min(1, "Employee id is required."),
  branchId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("Valid email address is required.")
    .optional()
    .nullable()
    .or(z.literal("")),
  employeeType: z.nativeEnum(EmployeeType).optional(),
  shiftAccess: z.string().trim().max(80).optional().nullable(),
  salaryPkr: z.coerce.number().int().min(0).max(5_000_000).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
  permissions: permissionsSchema.optional(),
  resetPassword: z.boolean().optional(),
});

export function mapEmployeeTypeToRole(employeeType: EmployeeType): UserRole {
  switch (employeeType) {
    case EmployeeType.MANAGER:
      return UserRole.MANAGER;
    case EmployeeType.RECEPTIONIST:
      return UserRole.RECEPTIONIST;
    case EmployeeType.TRAINER:
    case EmployeeType.MAINTENANCE:
    case EmployeeType.OTHER:
      return UserRole.TRAINER;
  }
}

export function defaultPermissionsForEmployeeType(
  employeeType: EmployeeType
): PermissionsMap {
  if (employeeType === EmployeeType.MAINTENANCE || employeeType === EmployeeType.OTHER) {
    return {
      registerMembers: false,
      markAttendance: false,
      collectFees: false,
      editPayments: false,
      logExpenses: false,
      viewReports: false,
      postAnnouncements: false,
      manageSettings: false,
      manageStaff: false,
    };
  }
  return { ...ROLE_DEFAULT_PERMISSIONS[mapEmployeeTypeToRole(employeeType)] };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");
    const typeParam = url.searchParams.get("type");
    const activeOnly = url.searchParams.get("activeOnly") === "true";

    const auth = await requireAuth({ requestedBranchId });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const canManage = hasPermission(user, "manageStaff");
    const canViewTrainers =
      typeParam === EmployeeType.TRAINER &&
      (canManage || hasPermission(user, "registerMembers"));

    if (!canManage && !canViewTrainers) {
      return NextResponse.json(
        { error: "Missing required permission: manageStaff" },
        { status: 403 }
      );
    }

    const validType =
      typeParam &&
      Object.values(EmployeeType).includes(typeParam as EmployeeType)
        ? (typeParam as EmployeeType)
        : undefined;

    const employees = await prisma.employee.findMany({
      where: {
        tenantId,
        branchId,
        ...(validType ? { employeeType: validType } : {}),
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ createdAt: "asc" }],
      include: {
        membership: {
          select: {
            id: true,
            userId: true,
            role: true,
            shiftAccess: true,
            permissions: true,
            isActive: true,
            user: {
              select: {
                id: true,
                email: true,
                mustChangePassword: true,
                lastLoginAt: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ employees });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createEmployeeSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("manageStaff", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const normalizedEmail = data.email?.trim().toLowerCase() || null;

    if (data.createAccount && !normalizedEmail) {
      return NextResponse.json(
        { error: "Email address is required when creating a login account." },
        { status: 400 }
      );
    }

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      include: { tenant: { select: { name: true } } },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }

    let existingUser: { id: string; email: string; name: string } | null = null;
    if (data.createAccount && normalizedEmail) {
      const found = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: {
          memberships: {
            where: { tenantId, role: { not: UserRole.MEMBER } },
            select: { id: true },
          },
        },
      });
      if (found) {
        if (found.memberships.length > 0) {
          return NextResponse.json(
            {
              error:
                "This email already has an active staff/owner account in this gym.",
            },
            { status: 409 }
          );
        }
        existingUser = { id: found.id, email: found.email, name: found.name };
      }
    }

    const tempPassword =
      data.createAccount && !existingUser ? generateTemporaryPassword(12) : null;
    const role = mapEmployeeTypeToRole(data.employeeType);
    const mergedPermissions = {
      ...defaultPermissionsForEmployeeType(data.employeeType),
      ...(data.permissions ?? {}),
    };

    const created = await prisma.$transaction(async (tx) => {
      const employee = await tx.employee.create({
        data: {
          tenantId,
          branchId,
          name: data.name,
          phone: data.phone?.trim() || null,
          email: normalizedEmail,
          employeeType: data.employeeType,
          shiftAccess: data.shiftAccess?.trim() || null,
          salaryPkr: data.salaryPkr,
          notes: data.notes?.trim() || null,
          isActive: true,
        },
      });

      if (data.createAccount && normalizedEmail) {
        const userRecord = existingUser
          ? existingUser
          : await tx.user.create({
              data: {
                name: data.name,
                email: normalizedEmail,
                phone: data.phone?.trim() || null,
                passwordHash: hashPassword(tempPassword!),
                mustChangePassword: true,
                emailVerified: true,
                isActive: true,
              },
              select: { id: true, email: true, name: true },
            });

        await tx.tenantMembership.create({
          data: {
            userId: userRecord.id,
            tenantId,
            branchId,
            role,
            shiftAccess: data.shiftAccess?.trim() || null,
            permissions: mergedPermissions,
            isActive: true,
            employeeId: employee.id,
          },
        });
      }

      return tx.employee.findUnique({
        where: { id: employee.id },
        include: {
          membership: {
            select: {
              id: true,
              userId: true,
              role: true,
              shiftAccess: true,
              permissions: true,
              isActive: true,
              user: {
                select: {
                  id: true,
                  email: true,
                  mustChangePassword: true,
                  lastLoginAt: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });
    });

    let emailDelivery = null;
    if (data.createAccount && normalizedEmail) {
      if (existingUser) {
        emailDelivery = await sendWorkspaceLinkedEmail({
          to: normalizedEmail,
          recipientName: data.name,
          gymName: branch.tenant.name,
          branchName: branch.name,
          roleLabel: "Employee Account",
        });
      } else if (tempPassword) {
        emailDelivery = await sendWelcomeEmail({
          to: normalizedEmail,
          recipientName: data.name,
          gymName: branch.tenant.name,
          branchName: branch.name,
          temporaryPassword: tempPassword,
          roleLabel: "Employee Account",
        });
      }
    }

    return NextResponse.json(
      {
        employee: created,
        linkedExistingUser: Boolean(existingUser),
        emailDelivery,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await parseJsonBody(request, updateEmployeeSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("manageStaff", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user: actor, tenantId, branchId } = auth.ctx;

    const existing = await prisma.employee.findFirst({
      where: { id: data.id, tenantId, branchId },
      include: {
        tenant: { select: { name: true } },
        branch: { select: { name: true } },
        membership: {
          include: {
            user: { select: { id: true, email: true, name: true } },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Employee not found." },
        { status: 404 }
      );
    }

    if (
      existing.membership?.userId === actor.id &&
      data.isActive === false
    ) {
      return NextResponse.json(
        { error: "You cannot deactivate your own employee account." },
        { status: 400 }
      );
    }

    const nextEmployeeType = data.employeeType ?? existing.employeeType;
    const nextRole = mapEmployeeTypeToRole(nextEmployeeType);
    const nextEmail =
      data.email !== undefined
        ? data.email?.trim().toLowerCase() || null
        : existing.email;

    let tempPassword: string | null = null;
    if (data.resetPassword) {
      if (!existing.membership) {
        return NextResponse.json(
          { error: "This employee does not have a login account yet." },
          { status: 400 }
        );
      }
      tempPassword = generateTemporaryPassword(12);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.phone !== undefined
            ? { phone: data.phone?.trim() || null }
            : {}),
          ...(data.email !== undefined && !existing.membership
            ? { email: nextEmail }
            : {}),
          ...(data.employeeType !== undefined
            ? { employeeType: data.employeeType }
            : {}),
          ...(data.shiftAccess !== undefined
            ? { shiftAccess: data.shiftAccess?.trim() || null }
            : {}),
          ...(data.salaryPkr !== undefined
            ? { salaryPkr: data.salaryPkr }
            : {}),
          ...(data.notes !== undefined
            ? { notes: data.notes?.trim() || null }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
      });

      if (existing.membership) {
        const nextPermissions = data.permissions
          ? {
              ...(typeof existing.membership.permissions === "object" &&
              existing.membership.permissions
                ? existing.membership.permissions
                : defaultPermissionsForEmployeeType(nextEmployeeType)),
              ...data.permissions,
            }
          : undefined;

        await tx.tenantMembership.update({
          where: { id: existing.membership.id },
          data: {
            ...(data.employeeType !== undefined ? { role: nextRole } : {}),
            ...(data.shiftAccess !== undefined
              ? { shiftAccess: data.shiftAccess?.trim() || null }
              : {}),
            ...(nextPermissions !== undefined
              ? { permissions: nextPermissions }
              : {}),
            ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          },
        });

        if (tempPassword) {
          await tx.user.update({
            where: { id: existing.membership.userId },
            data: {
              passwordHash: hashPassword(tempPassword),
              mustChangePassword: true,
            },
          });
        }
      }

      return tx.employee.findUnique({
        where: { id: existing.id },
        include: {
          membership: {
            select: {
              id: true,
              userId: true,
              role: true,
              shiftAccess: true,
              permissions: true,
              isActive: true,
              user: {
                select: {
                  id: true,
                  email: true,
                  mustChangePassword: true,
                  lastLoginAt: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });
    });

    let emailDelivery = null;
    if (tempPassword && existing.membership) {
      emailDelivery = await sendWelcomeEmail({
        to: existing.membership.user.email,
        recipientName: updated?.name ?? existing.name,
        gymName: existing.tenant.name,
        branchName: existing.branch.name,
        temporaryPassword: tempPassword,
        roleLabel: "Employee Account",
      });
    }

    return NextResponse.json({ employee: updated, emailDelivery });
  } catch (error) {
    return handleApiError(error);
  }
}
