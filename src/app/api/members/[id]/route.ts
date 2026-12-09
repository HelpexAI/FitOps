import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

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
        userAccount: {
          select: {
            id: true,
            email: true,
            mustChangePassword: true,
            isActive: true,
            lastLoginAt: true,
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
          select: { id: true, name: true, role: true },
        },
      },
    });

    return NextResponse.json({
      member,
      transactions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
