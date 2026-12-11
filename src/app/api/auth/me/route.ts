import { NextResponse } from "next/server";
import { UserRole } from "@/app/generated/prisma/client";
import {
  getSessionClaims,
  listUserMemberships,
  normalizePermissions,
  resolveBranchId,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const claims = await getSessionClaims();
    if (!claims) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const membership = claims.membershipId
      ? await prisma.tenantMembership.findUnique({
          where: { id: claims.membershipId },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                mustChangePassword: true,
                isActive: true,
              },
            },
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true,
                planTier: true,
                onboardingCompleted: true,
                isActive: true,
              },
            },
            branch: {
              select: {
                id: true,
                name: true,
                code: true,
                city: true,
                address: true,
                defaultRegFee: true,
                enforceGenderShifts: true,
                weeklyTimings: true,
              },
            },
          },
        })
      : await prisma.tenantMembership.findFirst({
          where: {
            userId: claims.sub,
            tenantId: claims.tenantId,
            role: claims.role,
            isActive: true,
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                mustChangePassword: true,
                isActive: true,
              },
            },
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true,
                planTier: true,
                onboardingCompleted: true,
                isActive: true,
              },
            },
            branch: {
              select: {
                id: true,
                name: true,
                code: true,
                city: true,
                address: true,
                defaultRegFee: true,
                enforceGenderShifts: true,
                weeklyTimings: true,
              },
            },
          },
        });

    if (
      !membership ||
      !membership.isActive ||
      !membership.user.isActive ||
      !membership.tenant.isActive ||
      membership.userId !== claims.sub ||
      membership.tenantId !== claims.tenantId
    ) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const user = {
      id: membership.user.id,
      membershipId: membership.id,
      tenantId: membership.tenantId,
      branchId: membership.branchId,
      name: membership.user.name,
      email: membership.user.email,
      phone: membership.user.phone,
      role: membership.role,
      shiftAccess: membership.shiftAccess,
      permissions: normalizePermissions(membership.permissions, membership.role),
      mustChangePassword: membership.user.mustChangePassword,
      isActive: membership.isActive,
      memberId: membership.memberId,
      employeeId: membership.employeeId,
    };

    const resolved = await resolveBranchId(user, requestedBranchId);
    if ("error" in resolved) {
      return resolved.error;
    }

    const branchId = resolved.branchId;
    const branch =
      membership.branch && membership.branch.id === branchId
        ? membership.branch
        : await prisma.branch.findUnique({
            where: { id: branchId },
            select: {
              id: true,
              name: true,
              code: true,
              city: true,
              address: true,
              defaultRegFee: true,
              enforceGenderShifts: true,
              weeklyTimings: true,
            },
          });

    let member = null;
    let memberReceipts: Array<{
      id: string;
      txnCode: string;
      type: string;
      amount: number;
      paymentMethod: string;
      description: string | null;
      createdAt: Date;
    }> = [];

    if (user.role === UserRole.MEMBER && user.memberId) {
      member = await prisma.member.findFirst({
        where: { id: user.memberId, tenantId: user.tenantId, branchId },
        include: {
          subscriptions: {
            orderBy: { endDate: "desc" },
            take: 5,
          },
        },
      });

      if (member) {
        const refIds = [member.id, ...member.subscriptions.map((s) => s.id)];
        memberReceipts = await prisma.transaction.findMany({
          where: {
            tenantId: user.tenantId,
            branchId,
            referenceId: { in: refIds },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            txnCode: true,
            type: true,
            amount: true,
            paymentMethod: true,
            description: true,
            createdAt: true,
          },
        });
      }
    }

    const memberships = await listUserMemberships(user.id);

    return NextResponse.json({
      user,
      tenant: membership.tenant,
      branch,
      member,
      memberReceipts,
      memberships,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
