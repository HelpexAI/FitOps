import { NextResponse } from "next/server";
import { z } from "zod";
import {
  MemberStatus,
  PaymentMethod,
  SubscriptionStatus,
  TransactionType,
} from "@/app/generated/prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  generateNextTxnCode,
  handleApiError,
  parseJsonBody,
} from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const collectDuesSchema = z.object({
  mode: z.literal("COLLECT_DUES"),
  branchId: z.string().min(1).optional(),
  subscriptionId: z.string().min(1).optional(),
  amount: z.coerce.number().int().positive("Payment amount must be greater than 0."),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  promisedDueDate: z.coerce.date().optional().nullable(),
});

const renewPackageSchema = z.object({
  mode: z.literal("RENEW"),
  branchId: z.string().min(1).optional(),
  packageName: z.string().trim().min(2).max(120),
  durationDays: z.coerce.number().int().min(1).max(730).default(30),
  startDate: z.coerce.date().optional(),
  totalFee: z.coerce.number().int().min(0),
  discount: z.coerce.number().int().min(0).default(0),
  paidAmount: z.coerce.number().int().min(0),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  promisedDueDate: z.coerce.date().optional().nullable(),
});

const paymentActionSchema = z.discriminatedUnion("mode", [
  collectDuesSchema,
  renewPackageSchema,
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const body = await parseJsonBody(request, paymentActionSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("collectFees", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const { id: memberId } = await context.params;

    const member = await prisma.member.findFirst({
      where: { id: memberId, tenantId, branchId },
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (data.mode === "COLLECT_DUES") {
      const targetSub = data.subscriptionId
        ? await prisma.subscription.findFirst({
            where: {
              id: data.subscriptionId,
              memberId: member.id,
              tenantId,
              branchId,
            },
          })
        : await prisma.subscription.findFirst({
            where: {
              memberId: member.id,
              tenantId,
              branchId,
              balanceDue: { gt: 0 },
            },
            orderBy: { endDate: "desc" },
          });

      if (!targetSub) {
        return NextResponse.json(
          { error: "No subscription with pending dues found for this member." },
          { status: 404 }
        );
      }

      if (data.amount > targetSub.balanceDue) {
        return NextResponse.json(
          {
            error: `Payment amount (Rs. ${data.amount}) exceeds remaining balance (Rs. ${targetSub.balanceDue}).`,
          },
          { status: 400 }
        );
      }

      const now = new Date();
      const newPaidAmount = targetSub.paidAmount + data.amount;
      const newBalanceDue = targetSub.balanceDue - data.amount;
      const isExpired = targetSub.endDate < now;

      let nextSubStatus: SubscriptionStatus = SubscriptionStatus.ACTIVE;
      if (isExpired) {
        nextSubStatus = SubscriptionStatus.EXPIRED;
      } else if (newBalanceDue > 0) {
        nextSubStatus = SubscriptionStatus.PARTIAL_DUES;
      }

      const msIn3Days = 3 * 24 * 60 * 60 * 1000;
      let nextMemberStatus: MemberStatus = MemberStatus.ACTIVE;
      if (isExpired) {
        nextMemberStatus = MemberStatus.EXPIRED;
      } else if (targetSub.endDate.getTime() - now.getTime() <= msIn3Days) {
        nextMemberStatus = MemberStatus.EXPIRING_SOON;
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedSub = await tx.subscription.update({
          where: { id: targetSub.id },
          data: {
            paidAmount: newPaidAmount,
            balanceDue: newBalanceDue,
            promisedDueDate:
              newBalanceDue === 0
                ? null
                : (data.promisedDueDate ?? targetSub.promisedDueDate),
            status: nextSubStatus,
          },
        });

        const updatedMember = await tx.member.update({
          where: { id: member.id },
          data: { status: nextMemberStatus },
        });

        const txnCode = await generateNextTxnCode(tx, tenantId);
        const transaction = await tx.transaction.create({
          data: {
            tenantId,
            branchId,
            txnCode,
            type: TransactionType.SUBSCRIPTION,
            amount: data.amount,
            paymentMethod: data.paymentMethod,
            referenceId: updatedSub.id,
            description: `${member.name} (${member.memberCode}) — Dues Settlement (${updatedSub.packageName})`,
            createdById: user.id,
          },
        });

        return { subscription: updatedSub, member: updatedMember, transaction };
      });

      return NextResponse.json(result, { status: 201 });
    }

    // mode === "RENEW"
    const netTotal = Math.max(0, data.totalFee - data.discount);
    if (data.paidAmount > netTotal) {
      return NextResponse.json(
        {
          error: `Paid amount (Rs. ${data.paidAmount}) cannot exceed net package fee (Rs. ${netTotal}).`,
        },
        { status: 400 }
      );
    }

    const startDate = data.startDate ?? new Date();
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + data.durationDays);
    const balanceDue = Math.max(0, netTotal - data.paidAmount);

    const renewalResult = await prisma.$transaction(async (tx) => {
      const subscription = await tx.subscription.create({
        data: {
          tenantId,
          branchId,
          memberId: member.id,
          packageName: data.packageName,
          startDate,
          endDate,
          totalFee: data.totalFee,
          discount: data.discount,
          paidAmount: data.paidAmount,
          balanceDue,
          promisedDueDate:
            balanceDue > 0 ? (data.promisedDueDate ?? null) : null,
          status:
            balanceDue > 0
              ? SubscriptionStatus.PARTIAL_DUES
              : SubscriptionStatus.ACTIVE,
        },
      });

      const updatedMember = await tx.member.update({
        where: { id: member.id },
        data: { status: MemberStatus.ACTIVE },
      });

      let transaction = null;
      if (data.paidAmount > 0) {
        const txnCode = await generateNextTxnCode(tx, tenantId);
        transaction = await tx.transaction.create({
          data: {
            tenantId,
            branchId,
            txnCode,
            type: TransactionType.SUBSCRIPTION,
            amount: data.paidAmount,
            paymentMethod: data.paymentMethod,
            referenceId: subscription.id,
            description: `${member.name} (${member.memberCode}) — Renewal (${data.packageName})`,
            createdById: user.id,
          },
        });
      }

      return { subscription, member: updatedMember, transaction };
    });

    return NextResponse.json(renewalResult, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
