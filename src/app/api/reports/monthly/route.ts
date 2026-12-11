import { NextResponse } from "next/server";
import { PaymentMethod, TransactionType } from "@/app/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

function resolveDateRange(url: URL): { start: Date; end: Date } {
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");
  const monthParam = url.searchParams.get("month");

  if (fromParam || toParam) {
    const start = fromParam
      ? new Date(fromParam)
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = toParam ? new Date(toParam) : new Date();
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      if (toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
        end.setUTCHours(23, 59, 59, 999);
      }
      return { start, end };
    }
  }

  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [y, m] = monthParam.split("-").map(Number);
    return {
      start: new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0)),
      end: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
    };
  }

  const now = new Date();
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999)),
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission("viewReports", { requestedBranchId });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const { start, end } = resolveDateRange(url);
    const typeFilter = url.searchParams.get("type");
    const methodFilter = url.searchParams.get("paymentMethod");

    const transactions = await prisma.transaction.findMany({
      where: {
        tenantId,
        branchId,
        createdAt: { gte: start, lte: end },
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

    let subscriptionIncome = 0;
    let registrationIncome = 0;
    let walkInIncome = 0;
    let totalExpenses = 0;

    const methodTotals: Record<PaymentMethod, number> = {
      CASH: 0,
      RAAST: 0,
      BANK_TRANSFER: 0,
      EASYPAISA: 0,
      JAZZCASH: 0,
    };

    for (const txn of transactions) {
      if (txn.type === TransactionType.EXPENSE) {
        totalExpenses += txn.amount;
        continue;
      }

      if (txn.type === TransactionType.SUBSCRIPTION) {
        subscriptionIncome += txn.amount;
      } else if (txn.type === TransactionType.REGISTRATION) {
        registrationIncome += txn.amount;
      } else if (txn.type === TransactionType.WALKIN) {
        walkInIncome += txn.amount;
      }

      methodTotals[txn.paymentMethod] += txn.amount;
    }

    const grossIncome = subscriptionIncome + registrationIncome + walkInIncome;
    const netProfit = grossIncome - totalExpenses;
    const netMarginPercent =
      grossIncome > 0 ? Number(((netProfit / grossIncome) * 100).toFixed(1)) : 0;

    const cashTotal = methodTotals.CASH;
    const raastAndBankTotal = methodTotals.RAAST + methodTotals.BANK_TRANSFER;
    const mobileWalletTotal = methodTotals.EASYPAISA + methodTotals.JAZZCASH;

    const pct = (part: number) =>
      grossIncome > 0 ? Math.round((part / grossIncome) * 100) : 0;

    const filteredTransactions = transactions.filter((t) => {
      if (typeFilter === "INCOME" && t.type === TransactionType.EXPENSE) return false;
      if (typeFilter === "EXPENSE" && t.type !== TransactionType.EXPENSE) return false;
      if (
        methodFilter &&
        Object.values(PaymentMethod).includes(methodFilter as PaymentMethod) &&
        t.paymentMethod !== methodFilter
      ) {
        return false;
      }
      return true;
    });

    return NextResponse.json({
      dateRange: {
        from: start.toISOString(),
        to: end.toISOString(),
      },
      summary: {
        grossIncome,
        totalExpenses,
        netProfit,
        netMarginPercent,
        incomeBreakdown: {
          subscription: subscriptionIncome,
          registration: registrationIncome,
          walkIn: walkInIncome,
        },
        paymentMethodSplit: {
          exact: methodTotals,
          grouped: {
            cash: { amount: cashTotal, percent: pct(cashTotal) },
            raastAndBank: {
              amount: raastAndBankTotal,
              percent: pct(raastAndBankTotal),
            },
            easyPaisaAndJazzCash: {
              amount: mobileWalletTotal,
              percent: pct(mobileWalletTotal),
            },
          },
        },
      },
      transactions: filteredTransactions.map((t) => ({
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
