import { NextResponse } from "next/server";
import { z } from "zod";
import { TransactionType } from "@/app/generated/prisma/client";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/super-admin-auth";

const updateGymSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
});

const deleteGymSchema = z.object({
  id: z.string().min(1, "Gym id is required."),
});

export async function GET(request: Request) {
  try {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim() ?? "";
    const statusFilter = url.searchParams.get("status") ?? "ALL";

    const [gyms, totalBranches, totalMembers, incomeAgg] = await Promise.all([
      prisma.tenant.findMany({
        where: {
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { ownerName: { contains: search, mode: "insensitive" } },
                  { email: { contains: search, mode: "insensitive" } },
                  { slug: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
          ...(statusFilter === "ACTIVE"
            ? { isActive: true }
            : statusFilter === "SUSPENDED"
              ? { isActive: false }
              : statusFilter === "ONBOARDING_PENDING"
                ? { onboardingCompleted: false }
                : {}),
        },
        orderBy: { createdAt: "desc" },
        include: {
          branches: {
            orderBy: { createdAt: "asc" },
            take: 1,
            select: {
              id: true,
              name: true,
              city: true,
              phone: true,
            },
          },
          _count: {
            select: {
              branches: true,
              members: true,
              memberships: true,
              transactions: true,
            },
          },
        },
      }),
      prisma.branch.count(),
      prisma.member.count(),
      prisma.transaction.aggregate({
        where: { type: { not: TransactionType.EXPENSE } },
        _sum: { amount: true },
      }),
    ]);

    const totalGyms = await prisma.tenant.count();
    const activeGyms = await prisma.tenant.count({ where: { isActive: true } });
    const pendingOnboardingCount = await prisma.tenant.count({
      where: { onboardingCompleted: false },
    });

    return NextResponse.json({
      summary: {
        totalGyms,
        activeGyms,
        suspendedGyms: totalGyms - activeGyms,
        pendingOnboardingCount,
        totalBranches,
        totalMembers,
        platformGrossVolume: incomeAgg._sum.amount ?? 0,
      },
      gyms: gyms.map((g) => ({
        id: g.id,
        name: g.name,
        slug: g.slug,
        ownerName: g.ownerName,
        email: g.email,
        phone: g.phone,
        planTier: g.planTier,
        onboardingCompleted: g.onboardingCompleted,
        isActive: g.isActive,
        createdAt: g.createdAt,
        primaryBranch: g.branches[0] ?? null,
        counts: {
          branches: g._count.branches,
          members: g._count.members,
          users: g._count.memberships,
          transactions: g._count.transactions,
        },
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await parseJsonBody(request, updateGymSchema);
    if (!body.ok) return body.response;

    const auth = await requireSuperAdmin();
    if (!auth.ok) return auth.response;

    const { id, name, isActive, onboardingCompleted } = body.data;

    const existing = await prisma.tenant.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Gym not found." }, { status: 404 });
    }

    const updated = await prisma.tenant.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        ...(onboardingCompleted !== undefined ? { onboardingCompleted } : {}),
      },
    });

    return NextResponse.json({ gym: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return auth.response;

    const body = await parseJsonBody(request, deleteGymSchema);
    if (!body.ok) return body.response;

    const { id } = body.data;

    const existing = await prisma.tenant.findUnique({
      where: { id },
      select: { id: true, name: true, email: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Gym not found." }, { status: 404 });
    }

    const summary = await prisma.$transaction(async (tx) => {
      const memberships = await tx.tenantMembership.findMany({
        where: { tenantId: id },
        select: { userId: true },
      });
      const candidateUserIds = Array.from(
        new Set(memberships.map((m) => m.userId))
      );

      await tx.transaction.deleteMany({ where: { tenantId: id } });
      await tx.employeeSalary.deleteMany({ where: { tenantId: id } });
      await tx.expense.deleteMany({ where: { tenantId: id } });
      await tx.attendance.deleteMany({ where: { tenantId: id } });
      await tx.walkInEntry.deleteMany({ where: { tenantId: id } });
      await tx.subscription.deleteMany({ where: { tenantId: id } });
      await tx.announcement.deleteMany({ where: { tenantId: id } });
      await tx.tenantMembership.deleteMany({ where: { tenantId: id } });
      await tx.employee.deleteMany({ where: { tenantId: id } });
      await tx.member.deleteMany({ where: { tenantId: id } });
      await tx.branch.deleteMany({ where: { tenantId: id } });
      await tx.tenant.delete({ where: { id } });

      let deletedOrphanUsers = 0;
      if (candidateUserIds.length > 0) {
        const orphanUsers = await tx.user.findMany({
          where: {
            id: { in: candidateUserIds },
            memberships: { none: {} },
          },
          select: { id: true, email: true },
        });

        if (orphanUsers.length > 0) {
          const orphanIds = orphanUsers.map((u) => u.id);
          const orphanEmails = orphanUsers.map((u) => u.email);
          await tx.verificationToken.deleteMany({
            where: {
              OR: [
                { userId: { in: orphanIds } },
                { email: { in: orphanEmails } },
              ],
            },
          });
          const deletedUsers = await tx.user.deleteMany({
            where: { id: { in: orphanIds } },
          });
          deletedOrphanUsers = deletedUsers.count;
        }
      }

      return { deletedOrphanUsers };
    });

    return NextResponse.json({
      deleted: true,
      id: existing.id,
      name: existing.name,
      deletedOrphanUsers: summary.deletedOrphanUsers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
