import { NextResponse } from "next/server";
import { z } from "zod";
import { UserRole } from "@/app/generated/prisma/client";
import {
  defaultPermissionsForEmployeeType,
  mapEmployeeTypeToRole,
} from "@/app/api/employees/route";
import {
  generateTemporaryPassword,
  hashPassword,
  PERMISSION_KEYS,
  requirePermission,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { sendWelcomeEmail, sendWorkspaceLinkedEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const permissionsSchema = z.object(
  Object.fromEntries(
    PERMISSION_KEYS.map((k) => [k, z.boolean().optional()])
  ) as Record<(typeof PERMISSION_KEYS)[number], z.ZodOptional<z.ZodBoolean>>
);

const createAccountSchema = z.object({
  branchId: z.string().min(1).optional(),
  email: z.string().trim().email("Valid email address is required.").optional(),
  permissions: permissionsSchema.optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const body = await parseJsonBody(request, createAccountSchema);
    if (!body.ok) return body.response;

    const auth = await requirePermission("manageStaff", {
      requestedBranchId: body.data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const { id } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id, tenantId, branchId },
      include: {
        tenant: { select: { name: true } },
        branch: { select: { name: true } },
        membership: { select: { id: true } },
      },
    });

    if (!employee) {
      return NextResponse.json(
        { error: "Employee not found." },
        { status: 404 }
      );
    }

    if (employee.membership) {
      return NextResponse.json(
        { error: "This employee already has a login account." },
        { status: 409 }
      );
    }

    const resolvedEmail = (
      body.data.email ??
      employee.email ??
      ""
    )
      .trim()
      .toLowerCase();

    if (!resolvedEmail) {
      return NextResponse.json(
        { error: "Provide an email address before creating a login account." },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: resolvedEmail },
      include: {
        memberships: {
          where: { tenantId, role: { not: UserRole.MEMBER } },
          select: { id: true },
        },
      },
    });

    if (existingUser && existingUser.memberships.length > 0) {
      return NextResponse.json(
        {
          error:
            "This email already has an active staff/owner account in this gym.",
        },
        { status: 409 }
      );
    }

    const tempPassword = existingUser ? null : generateTemporaryPassword(12);
    const role = mapEmployeeTypeToRole(employee.employeeType);
    const mergedPermissions = {
      ...defaultPermissionsForEmployeeType(employee.employeeType),
      ...(body.data.permissions ?? {}),
    };

    const updated = await prisma.$transaction(async (tx) => {
      if (employee.email !== resolvedEmail) {
        await tx.employee.update({
          where: { id: employee.id },
          data: { email: resolvedEmail },
        });
      }

      const userRecord = existingUser
        ? existingUser
        : await tx.user.create({
            data: {
              name: employee.name,
              email: resolvedEmail,
              phone: employee.phone,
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
          shiftAccess: employee.shiftAccess,
          permissions: mergedPermissions,
          isActive: employee.isActive,
          employeeId: employee.id,
        },
      });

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

    const emailDelivery = existingUser
      ? await sendWorkspaceLinkedEmail({
          to: resolvedEmail,
          recipientName: employee.name,
          gymName: employee.tenant.name,
          branchName: employee.branch.name,
          roleLabel: "Employee Account",
        })
      : await sendWelcomeEmail({
          to: resolvedEmail,
          recipientName: employee.name,
          gymName: employee.tenant.name,
          branchName: employee.branch.name,
          temporaryPassword: tempPassword!,
          roleLabel: "Employee Account",
        });

    return NextResponse.json({
      employee: updated,
      linkedExistingUser: Boolean(existingUser),
      emailDelivery,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
