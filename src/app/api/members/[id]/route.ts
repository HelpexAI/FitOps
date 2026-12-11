import { NextResponse } from "next/server";
import { z } from "zod";
import { Gender, MemberStatus, UserRole } from "@/app/generated/prisma/client";
import {
  generateTemporaryPassword,
  hashPassword,
  requirePermission,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const updateMemberSchema = z.object({
  branchId: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Full name is required.").max(120).optional(),
  phone: z.string().trim().min(7, "Phone number is required.").max(30).optional(),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .optional()
    .nullable()
    .or(z.literal("")),
  emergencyPhone: z.string().trim().max(30).optional().nullable().or(z.literal("")),
  gender: z.nativeEnum(Gender).optional(),
  assignedTrainer: z.string().trim().max(100).optional().nullable().or(z.literal("")),
  status: z.nativeEnum(MemberStatus).optional(),
  notes: z.string().trim().max(500).optional().nullable().or(z.literal("")),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission(
      ["registerMembers", "markAttendance", "collectFees", "viewReports"],
      { requestedBranchId }
    );
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const { id } = await context.params;

    const member = await prisma.member.findFirst({
      where: { id, tenantId, branchId },
      include: {
        subscriptions: {
          orderBy: { startDate: "desc" },
        },
        attendances: {
          orderBy: { checkedInAt: "desc" },
          take: 30,
        },
        membership: {
          select: {
            id: true,
            isActive: true,
            user: {
              select: {
                id: true,
                email: true,
                mustChangePassword: true,
                isActive: true,
                lastLoginAt: true,
              },
            },
          },
        },
      },
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const referenceIds = [
      member.id,
      ...member.subscriptions.map((s) => s.id),
    ];

    const transactions = await prisma.transaction.findMany({
      where: {
        tenantId,
        branchId,
        referenceId: { in: referenceIds },
      },
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            memberships: {
              where: { tenantId },
              select: { role: true },
              take: 1,
            },
          },
        },
      },
    });

    return NextResponse.json({
      member: {
        ...member,
        userAccount: member.membership
          ? {
              id: member.membership.user.id,
              email: member.membership.user.email,
              mustChangePassword: member.membership.user.mustChangePassword,
              isActive: member.membership.isActive && member.membership.user.isActive,
              lastLoginAt: member.membership.user.lastLoginAt,
            }
          : null,
      },
      transactions: transactions.map((t) => ({
        ...t,
        createdBy: {
          id: t.createdBy.id,
          name: t.createdBy.name,
          role: t.createdBy.memberships[0]?.role ?? "STAFF",
        },
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const body = await parseJsonBody(request, updateMemberSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("registerMembers", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const { id } = await context.params;

    const existing = await prisma.member.findFirst({
      where: { id, tenantId, branchId },
      include: {
        membership: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                _count: { select: { memberships: true } },
              },
            },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const nextEmail =
      data.email !== undefined
        ? data.email?.trim().toLowerCase() || null
        : existing.email;

    if (
      data.email !== undefined &&
      !nextEmail &&
      existing.membership
    ) {
      return NextResponse.json(
        {
          error:
            "Email cannot be cleared while a Member Portal account is active.",
        },
        { status: 400 }
      );
    }

    const emailChanged =
      data.email !== undefined &&
      existing.membership &&
      nextEmail &&
      nextEmail !== existing.membership.user.email;

    let targetUserForRelink: { id: string } | null = null;
    if (emailChanged && nextEmail) {
      const found = await prisma.user.findUnique({
        where: { email: nextEmail },
        include: {
          memberships: {
            where: { tenantId, role: UserRole.MEMBER },
            select: { id: true, memberId: true },
          },
        },
      });
      if (found) {
        const conflictInGym = found.memberships.some(
          (m) => m.memberId !== existing.id
        );
        if (conflictInGym) {
          return NextResponse.json(
            {
              error:
                "Another member in this gym already uses that portal email address.",
            },
            { status: 409 }
          );
        }
        targetUserForRelink = { id: found.id };
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const member = await tx.member.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.email !== undefined ? { email: nextEmail } : {}),
          ...(data.emergencyPhone !== undefined
            ? { emergencyPhone: data.emergencyPhone?.trim() || null }
            : {}),
          ...(data.gender !== undefined ? { gender: data.gender } : {}),
          ...(data.assignedTrainer !== undefined
            ? { assignedTrainer: data.assignedTrainer?.trim() || null }
            : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.notes !== undefined
            ? { notes: data.notes?.trim() || null }
            : {}),
        },
      });

      if (existing.membership) {
        const nextShiftAccess =
          data.gender !== undefined
            ? data.gender === Gender.FEMALE
              ? "Morning Ladies"
              : "Evening Gents"
            : undefined;

        if (emailChanged && nextEmail) {
          if (targetUserForRelink) {
            await tx.tenantMembership.update({
              where: { id: existing.membership.id },
              data: {
                userId: targetUserForRelink.id,
                ...(nextShiftAccess ? { shiftAccess: nextShiftAccess } : {}),
              },
            });
          } else if (existing.membership.user._count.memberships <= 1) {
            await tx.user.update({
              where: { id: existing.membership.userId },
              data: {
                email: nextEmail,
                ...(data.name !== undefined ? { name: data.name } : {}),
                ...(data.phone !== undefined ? { phone: data.phone } : {}),
              },
            });
            if (nextShiftAccess) {
              await tx.tenantMembership.update({
                where: { id: existing.membership.id },
                data: { shiftAccess: nextShiftAccess },
              });
            }
          } else {
            const newUser = await tx.user.create({
              data: {
                name: member.name,
                email: nextEmail,
                phone: member.phone,
                passwordHash: hashPassword(generateTemporaryPassword(12)),
                mustChangePassword: true,
                emailVerified: true,
                isActive: true,
              },
            });
            await tx.tenantMembership.update({
              where: { id: existing.membership.id },
              data: {
                userId: newUser.id,
                ...(nextShiftAccess ? { shiftAccess: nextShiftAccess } : {}),
              },
            });
          }
        } else if (nextShiftAccess) {
          await tx.tenantMembership.update({
            where: { id: existing.membership.id },
            data: { shiftAccess: nextShiftAccess },
          });
        }
      }

      return tx.member.findUnique({
        where: { id: existing.id },
        include: {
          membership: {
            select: {
              id: true,
              isActive: true,
              user: {
                select: {
                  id: true,
                  email: true,
                  mustChangePassword: true,
                  isActive: true,
                  lastLoginAt: true,
                },
              },
            },
          },
        },
      });
    });

    return NextResponse.json({ member: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
