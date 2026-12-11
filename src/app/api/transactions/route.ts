import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission("viewReports", { requestedBranchId });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const transactions = await prisma.transaction.findMany({
      where: { tenantId, branchId },
      orderBy: { createdAt: "desc" },
      take: 200,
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

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission("editPayments", { requestedBranchId });
    if (!auth.ok) return auth.response;

    return NextResponse.json(
      {
        error:
          "Transactions are append-only ledger records and cannot be deleted.",
      },
      { status: 403 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
