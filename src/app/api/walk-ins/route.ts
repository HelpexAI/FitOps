import { NextResponse } from "next/server";
import { z } from "zod";
import {
  Gender,
  PaymentMethod,
  Prisma,
  TransactionType,
} from "@/app/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  generateNextTxnCode,
  generateNextWalkInCode,
  handleApiError,
  parseJsonBody,
} from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const createWalkInSchema = z.object({
  branchId: z.string().min(1).optional(),
  visitorName: z.string().trim().min(2, "Visitor name is required.").max(120),
  phone: z.string().trim().max(30).optional().nullable(),
  gender: z.nativeEnum(Gender),
  passType: z.string().trim().min(2).max(80).default("Standard"),
  feeAmount: z.coerce.number().int().positive("Walk-in fee must be positive."),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  visitedAt: z.coerce.date().optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission(
      ["collectFees", "markAttendance", "viewReports"],
      { requestedBranchId }
    );
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const dateParam = url.searchParams.get("date");
    const search = url.searchParams.get("search")?.trim() ?? "";

    const where: Prisma.WalkInEntryWhereInput = {
      tenantId,
      branchId,
    };

    if (dateParam) {
      const start = new Date(`${dateParam}T00:00:00.000Z`);
      const end = new Date(`${dateParam}T23:59:59.999Z`);
      if (!Number.isNaN(start.getTime())) {
        where.visitedAt = { gte: start, lte: end };
      }
    }

    if (search) {
      where.OR = [
        { visitorName: { contains: search, mode: "insensitive" } },
        { passCode: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }

    const [entries, summary] = await Promise.all([
      prisma.walkInEntry.findMany({
        where,
        orderBy: { visitedAt: "desc" },
        take: 100,
        include: {
          loggedBy: {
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
      }),
      prisma.walkInEntry.aggregate({
        where,
        _count: { id: true },
        _sum: { feeAmount: true },
      }),
    ]);

    return NextResponse.json({
      walkIns: entries.map((w) => ({
        ...w,
        loggedBy: w.loggedBy
          ? {
              id: w.loggedBy.id,
              name: w.loggedBy.name,
              role: w.loggedBy.memberships[0]?.role ?? "STAFF",
            }
          : null,
      })),
      summary: {
        count: summary._count.id,
        totalCollected: summary._sum.feeAmount ?? 0,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createWalkInSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("collectFees", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const visitedAt = data.visitedAt ?? new Date();

    const result = await prisma.$transaction(async (tx) => {
      const passCode = await generateNextWalkInCode(tx, tenantId, branchId);

      const walkIn = await tx.walkInEntry.create({
        data: {
          tenantId,
          branchId,
          passCode,
          visitorName: data.visitorName,
          phone: data.phone?.trim() || null,
          gender: data.gender,
          passType: data.passType,
          feeAmount: data.feeAmount,
          paymentMethod: data.paymentMethod,
          visitedAt,
          loggedById: user.id,
        },
      });

      const txnCode = await generateNextTxnCode(tx, tenantId);
      const transaction = await tx.transaction.create({
        data: {
          tenantId,
          branchId,
          txnCode,
          type: TransactionType.WALKIN,
          amount: data.feeAmount,
          paymentMethod: data.paymentMethod,
          referenceId: walkIn.id,
          description: `${walkIn.visitorName} (${walkIn.passCode}) — ${walkIn.passType} Walk-In`,
          createdById: user.id,
          createdAt: visitedAt,
        },
      });

      return { walkIn, transaction };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
