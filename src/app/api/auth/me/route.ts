import { NextResponse } from "next/server";
import { UserRole } from "@/app/generated/prisma/client";
import {
  getSessionClaims,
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

    // Single primary DB query fetching user + tenant + branch (plus member if linked)
    const userRow = await prisma.user.findUnique({
      where: { id: claims.sub },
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
        memberId: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            planTier: true,
            onboardingCompleted: true,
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

    if (!userRow || !userRow.isActive || userRow.tenantId !== claims.tenantId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const user = {
      id: userRow.id,
      tenantId: userRow.tenantId,
      branchId: userRow.branchId,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone,
      role: userRow.role,
      shiftAccess: userRow.shiftAccess,
      permissions: normalizePermissions(userRow.permissions, userRow.role),
      mustChangePassword: userRow.mustChangePassword,
      isActive: userRow.isActive,
      memberId: userRow.memberId,
    };

    const resolved = await resolveBranchId(user, requestedBranchId);
    if ("error" in resolved) {
      return resolved.error;
    }

    const branchId = resolved.branchId;
    const branch =
      userRow.branch && userRow.branch.id === branchId
        ? userRow.branch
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

    return NextResponse.json({
      user,
      tenant: userRow.tenant,
      branch,
      member,
      memberReceipts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
