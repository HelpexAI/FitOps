import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ExpenseCategory,
  PaidFromAccount,
  PaymentMethod,
  Prisma,
  TransactionType,
} from "@/app/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  generateNextTxnCode,
  handleApiError,
  parseJsonBody,
} from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const createExpenseSchema = z.object({
  branchId: z.string().min(1).optional(),
  category: z.nativeEnum(ExpenseCategory),
  description: z.string().trim().min(2, "Description is required.").max(300),
  vendorName: z.string().trim().max(120).optional().nullable(),
  amount: z.coerce.number().int().positive("Expense amount must be positive."),
  paidFrom: z.nativeEnum(PaidFromAccount).default(PaidFromAccount.CASH_DRAWER),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  receiptUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  expenseDate: z.coerce.date().optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission(["logExpenses", "viewReports"], {
      requestedBranchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const categoryParam = url.searchParams.get("category");
    const monthParam = url.searchParams.get("month"); // YYYY-MM
    const fromParam = url.searchParams.get("from");
    const toParam = url.searchParams.get("to");

    const where: Prisma.ExpenseWhereInput = {
      tenantId,
      branchId,
    };

    if (
      categoryParam &&
      Object.values(ExpenseCategory).includes(categoryParam as ExpenseCategory)
    ) {
      where.category = categoryParam as ExpenseCategory;
    }

    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [yearStr, monthStr] = monthParam.split("-");
      const start = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
      const end = new Date(Date.UTC(Number(yearStr), Number(monthStr), 0, 23, 59, 59, 999));
      where.expenseDate = { gte: start, lte: end };
    } else if (fromParam || toParam) {
      where.expenseDate = {
        ...(fromParam ? { gte: new Date(fromParam) } : {}),
        ...(toParam ? { lte: new Date(toParam) } : {}),
      };
    }

    const [expenses, byCategory, totals] = await Promise.all([
      prisma.expense.findMany({
        where,
        orderBy: { expenseDate: "desc" },
        take: 200,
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
      prisma.expense.groupBy({
        by: ["category"],
        where,
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.expense.aggregate({
        where,
        _sum: { amount: true },
        _count: { id: true },
      }),
    ]);

    return NextResponse.json({
      expenses: expenses.map((e) => ({
        ...e,
        loggedBy: {
          id: e.loggedBy.id,
          name: e.loggedBy.name,
          role: e.loggedBy.memberships[0]?.role ?? "STAFF",
        },
      })),
      summary: {
        totalAmount: totals._sum.amount ?? 0,
        count: totals._count.id,
        byCategory: byCategory.map((row) => ({
          category: row.category,
          amount: row._sum.amount ?? 0,
          count: row._count.id,
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createExpenseSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("logExpenses", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const expenseDate = data.expenseDate ?? new Date();
    const paymentMethod =
      data.paymentMethod ??
      (data.paidFrom === PaidFromAccount.BANK_RAAST
        ? PaymentMethod.BANK_TRANSFER
        : PaymentMethod.CASH);

    const result = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          tenantId,
          branchId,
          category: data.category,
          description: data.description,
          vendorName: data.vendorName?.trim() || null,
          amount: data.amount,
          paidFrom: data.paidFrom,
          receiptUrl: data.receiptUrl?.trim() || null,
          loggedById: user.id,
          expenseDate,
        },
      });

      const txnCode = await generateNextTxnCode(tx, tenantId);
      const transaction = await tx.transaction.create({
        data: {
          tenantId,
          branchId,
          txnCode,
          type: TransactionType.EXPENSE,
          amount: data.amount,
          paymentMethod,
          referenceId: expense.id,
          description: data.vendorName?.trim()
            ? `${data.vendorName.trim()} — ${data.description}`
            : data.description,
          createdById: user.id,
          createdAt: expenseDate,
        },
      });

      return { expense, transaction };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
