import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ExpenseCategory,
  PaidFromAccount,
  PaymentMethod,
  TransactionType,
} from "@/app/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  generateNextTxnCode,
  handleApiError,
  parseJsonBody,
} from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const createSalarySchema = z.object({
  branchId: z.string().min(1).optional(),
  employeeId: z.string().min(1, "Employee is required."),
  salaryMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format."),
  paidAmount: z.coerce
    .number()
    .int()
    .positive("Paid amount must be greater than zero.")
    .max(10_000_000),
  bonus: z.coerce.number().int().min(0).max(5_000_000).default(0),
  deduction: z.coerce.number().int().min(0).max(5_000_000).default(0),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  paidFrom: z.nativeEnum(PaidFromAccount).default(PaidFromAccount.CASH_DRAWER),
  paidAt: z.coerce.date().optional(),
  note: z.string().trim().max(300).optional().nullable(),
});

function currentYearMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");
    const monthParam = url.searchParams.get("month");
    const employeeIdFilter = url.searchParams.get("employeeId");

    const auth = await requirePermission(
      ["manageStaff", "logExpenses", "viewReports"],
      { requestedBranchId }
    );
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const salaryMonth =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam)
        ? monthParam
        : currentYearMonth();

    const [employees, salaries] = await Promise.all([
      prisma.employee.findMany({
        where: { tenantId, branchId },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          employeeType: true,
          shiftAccess: true,
          salaryPkr: true,
          isActive: true,
        },
      }),
      prisma.employeeSalary.findMany({
        where: {
          tenantId,
          branchId,
          salaryMonth,
          ...(employeeIdFilter ? { employeeId: employeeIdFilter } : {}),
        },
        orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        include: {
          employee: {
            select: {
              id: true,
              name: true,
              employeeType: true,
              shiftAccess: true,
            },
          },
          paidBy: {
            select: { id: true, name: true },
          },
        },
      }),
    ]);

    const byEmployee = new Map<
      string,
      { bonus: number; deduction: number; paid: number; count: number; lastPaidAt: string | null }
    >();

    for (const s of salaries) {
      const prev = byEmployee.get(s.employeeId) ?? {
        bonus: 0,
        deduction: 0,
        paid: 0,
        count: 0,
        lastPaidAt: null,
      };
      byEmployee.set(s.employeeId, {
        bonus: prev.bonus + s.bonus,
        deduction: prev.deduction + s.deduction,
        paid: prev.paid + s.paidAmount,
        count: prev.count + 1,
        lastPaidAt: prev.lastPaidAt ?? s.paidAt.toISOString(),
      });
    }

    let totalBasePayroll = 0;
    let totalBonus = 0;
    let totalDeduction = 0;
    let totalNetPayable = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let paidEmployeesCount = 0;
    let partialEmployeesCount = 0;
    let unpaidEmployeesCount = 0;

    const payrollRows = employees
      .filter((e) => e.isActive || byEmployee.has(e.id))
      .map((emp) => {
        const agg = byEmployee.get(emp.id) ?? {
          bonus: 0,
          deduction: 0,
          paid: 0,
          count: 0,
          lastPaidAt: null,
        };
        const netPayable = Math.max(0, emp.salaryPkr + agg.bonus - agg.deduction);
        const balanceDue = Math.max(0, netPayable - agg.paid);

        let status: "PAID" | "PARTIAL" | "UNPAID" | "NO_BASE" = "NO_BASE";
        if (netPayable === 0 && agg.paid === 0) {
          status = "NO_BASE";
        } else if (balanceDue === 0) {
          status = "PAID";
          paidEmployeesCount += 1;
        } else if (agg.paid > 0) {
          status = "PARTIAL";
          partialEmployeesCount += 1;
        } else {
          status = "UNPAID";
          unpaidEmployeesCount += 1;
        }

        totalBasePayroll += emp.salaryPkr;
        totalBonus += agg.bonus;
        totalDeduction += agg.deduction;
        totalNetPayable += netPayable;
        totalPaid += agg.paid;
        totalRemaining += balanceDue;

        return {
          employeeId: emp.id,
          name: emp.name,
          phone: emp.phone,
          employeeType: emp.employeeType,
          shiftAccess: emp.shiftAccess,
          isActive: emp.isActive,
          baseSalary: emp.salaryPkr,
          bonus: agg.bonus,
          deduction: agg.deduction,
          netPayable,
          paidTotal: agg.paid,
          balanceDue,
          paymentsCount: agg.count,
          lastPaidAt: agg.lastPaidAt,
          status,
        };
      });

    return NextResponse.json({
      salaryMonth,
      summary: {
        totalBasePayroll,
        totalBonus,
        totalDeduction,
        totalNetPayable,
        totalPaid,
        totalRemaining,
        paidEmployeesCount,
        partialEmployeesCount,
        unpaidEmployeesCount,
        totalEmployees: payrollRows.length,
      },
      payroll: payrollRows,
      payments: salaries,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createSalarySchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission(["manageStaff", "logExpenses"], {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;

    const employee = await prisma.employee.findFirst({
      where: { id: data.employeeId, tenantId, branchId },
      select: {
        id: true,
        name: true,
        employeeType: true,
        salaryPkr: true,
      },
    });

    if (!employee) {
      return NextResponse.json(
        { error: "Employee not found in this branch." },
        { status: 404 }
      );
    }

    const paidAt = data.paidAt ?? new Date();
    const effectivePaymentMethod =
      data.paidFrom === PaidFromAccount.BANK_RAAST &&
      data.paymentMethod === PaymentMethod.CASH
        ? PaymentMethod.BANK_TRANSFER
        : data.paymentMethod;

    const descriptionParts = [
      `Salary (${data.salaryMonth}) — ${employee.name} [${employee.employeeType}]`,
    ];
    if (data.bonus > 0) descriptionParts.push(`+Bonus Rs. ${data.bonus}`);
    if (data.deduction > 0)
      descriptionParts.push(`-Deduction Rs. ${data.deduction}`);
    if (data.note?.trim()) descriptionParts.push(`(${data.note.trim()})`);
    const description = descriptionParts.join(" ");

    const result = await prisma.$transaction(async (tx) => {
      const txnCode = await generateNextTxnCode(tx, tenantId);

      const expense = await tx.expense.create({
        data: {
          tenantId,
          branchId,
          category: ExpenseCategory.SALARIES,
          description,
          vendorName: employee.name,
          amount: data.paidAmount,
          paidFrom: data.paidFrom,
          loggedById: user.id,
          expenseDate: paidAt,
        },
      });

      const transaction = await tx.transaction.create({
        data: {
          tenantId,
          branchId,
          txnCode,
          type: TransactionType.EXPENSE,
          amount: data.paidAmount,
          paymentMethod: effectivePaymentMethod,
          referenceId: expense.id,
          description,
          createdById: user.id,
          createdAt: paidAt,
        },
      });

      const salary = await tx.employeeSalary.create({
        data: {
          tenantId,
          branchId,
          employeeId: employee.id,
          salaryMonth: data.salaryMonth,
          baseSalary: employee.salaryPkr,
          bonus: data.bonus,
          deduction: data.deduction,
          paidAmount: data.paidAmount,
          paymentMethod: effectivePaymentMethod,
          paidFrom: data.paidFrom,
          note: data.note?.trim() || null,
          expenseId: expense.id,
          transactionId: transaction.id,
          txnCode,
          paidById: user.id,
          paidAt,
        },
        include: {
          employee: {
            select: {
              id: true,
              name: true,
              employeeType: true,
              shiftAccess: true,
            },
          },
          paidBy: {
            select: { id: true, name: true },
          },
        },
      });

      return { salary, expense, transaction };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
