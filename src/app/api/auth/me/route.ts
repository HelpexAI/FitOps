import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requireAuth({
      allowMustChangePassword: true,
      requestedBranchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;

    const [tenant, branch, member] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          slug: true,
          planTier: true,
          onboardingCompleted: true,
        },
      }),
      prisma.branch.findUnique({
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
      }),
      user.memberId
        ? prisma.member.findFirst({
            where: { id: user.memberId, tenantId, branchId },
            include: {
              subscriptions: {
                orderBy: { endDate: "desc" },
                take: 5,
              },
            },
          })
        : Promise.resolve(null),
    ]);

    let memberReceipts: Array<{
      id: string;
      txnCode: string;
      type: string;
      amount: number;
      paymentMethod: string;
      description: string | null;
      createdAt: Date;
    }> = [];

    if (member) {
      const refIds = [member.id, ...member.subscriptions.map((s) => s.id)];
      memberReceipts = await prisma.transaction.findMany({
        where: {
          tenantId,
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

    return NextResponse.json({
      user,
      tenant,
      branch,
      member,
      memberReceipts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
