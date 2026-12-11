import { NextResponse } from "next/server";
import { z } from "zod";
import {
  Gender,
  MemberStatus,
  PaymentMethod,
  Prisma,
  SubscriptionStatus,
  TransactionType,
  UserRole,
} from "@/app/generated/prisma/client";
import {
  generateTemporaryPassword,
  hashPassword,
  requirePermission,
} from "@/lib/auth";
import {
  generateNextMemberCode,
  generateNextTxnCode,
  handleApiError,
  parseJsonBody,
} from "@/lib/api-utils";
import { sendWelcomeEmail, sendWorkspaceLinkedEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const createMemberSchema = z
  .object({
    branchId: z.string().min(1).optional(),
    name: z.string().trim().min(2, "Full name is required.").max(120),
    phone: z.string().trim().min(7, "Phone number is required.").max(30),
    email: z.string().trim().email("Invalid email address.").optional().or(z.literal("")),
    emergencyPhone: z.string().trim().max(30).optional().or(z.literal("")),
    gender: z.nativeEnum(Gender),
    joiningDate: z.coerce.date().optional(),
    assignedTrainer: z.string().trim().max(100).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
    createPortalAccount: z.boolean().default(false),
    packageName: z.string().trim().min(2).max(120).default("Monthly Strength + Cardio"),
    durationDays: z.coerce.number().int().min(1).max(730).default(30),
    startDate: z.coerce.date().optional(),
    packageFee: z.coerce.number().int().min(0),
    discount: z.coerce.number().int().min(0).default(0),
    includeRegFee: z.boolean().default(true),
    regFeeAmount: z.coerce.number().int().min(0).optional(),
    paidAmount: z.coerce.number().int().min(0),
    paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
    promisedDueDate: z.coerce.date().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.createPortalAccount && (!data.email || data.email.trim() === "")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Email address is required to create a member portal account.",
      });
    }
  });

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requirePermission(
      ["registerMembers", "markAttendance", "collectFees", "viewReports"],
      { requestedBranchId }
    );
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const search = url.searchParams.get("search")?.trim() ?? "";
    const statusParam = url.searchParams.get("status");
    const genderParam = url.searchParams.get("gender");
    const duesOnly = url.searchParams.get("duesOnly") === "true";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get("limit") ?? "25") || 25)
    );

    const where: Prisma.MemberWhereInput = {
      tenantId,
      branchId,
    };

    if (search) {
      const cleanSearch = search.replace(/^#/, "").trim();
      const searchConditions: Prisma.MemberWhereInput[] = [
        { name: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
        { memberCode: { contains: cleanSearch, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ];
      if (/^\d+$/.test(cleanSearch)) {
        searchConditions.push({
          memberCode: {
            endsWith: `-${cleanSearch.padStart(3, "0")}`,
            mode: "insensitive",
          },
        });
      }
      where.OR = searchConditions;
    }

    if (
      statusParam &&
      Object.values(MemberStatus).includes(statusParam as MemberStatus)
    ) {
      where.status = statusParam as MemberStatus;
    }

    if (genderParam && Object.values(Gender).includes(genderParam as Gender)) {
      where.gender = genderParam as Gender;
    }

    if (duesOnly) {
      where.subscriptions = {
        some: { balanceDue: { gt: 0 } },
      };
    }

    const [total, members] = await Promise.all([
      prisma.member.count({ where }),
      prisma.member.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          subscriptions: {
            orderBy: { endDate: "desc" },
            take: 1,
          },
          membership: {
            select: {
              id: true,
              isActive: true,
              user: {
                select: {
                  id: true,
                  email: true,
                  mustChangePassword: true,
                  isActive: true,
                },
              },
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      members: members.map((m) => ({
        ...m,
        userAccount: m.membership
          ? {
              id: m.membership.user.id,
              email: m.membership.user.email,
              mustChangePassword: m.membership.user.mustChangePassword,
              isActive: m.membership.isActive && m.membership.user.isActive,
            }
          : null,
        latestSubscription: m.subscriptions[0] ?? null,
        pendingBalance: m.subscriptions[0]?.balanceDue ?? 0,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createMemberSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("registerMembers", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const normalizedEmail = data.email?.trim().toLowerCase() || null;

    let existingUser: { id: string; email: string; name: string } | null = null;
    if (data.createPortalAccount && normalizedEmail) {
      const found = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: {
          memberships: {
            where: { tenantId, role: UserRole.MEMBER },
            select: { id: true },
          },
        },
      });
      if (found) {
        if (found.memberships.length > 0) {
          return NextResponse.json(
            {
              error:
                "A member portal account with this email already exists in this gym.",
            },
            { status: 409 }
          );
        }
        existingUser = { id: found.id, email: found.email, name: found.name };
      }
    }

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      include: { tenant: { select: { name: true } } },
    });

    if (!branch) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }

    const appliedRegFee = data.includeRegFee
      ? (data.regFeeAmount ?? branch.defaultRegFee)
      : 0;
    const netPackageFee = Math.max(0, data.packageFee - data.discount);
    const grandTotal = netPackageFee + appliedRegFee;

    if (data.paidAmount > grandTotal) {
      return NextResponse.json(
        {
          error: `Paid amount (Rs. ${data.paidAmount}) cannot exceed total payable (Rs. ${grandTotal}).`,
        },
        { status: 400 }
      );
    }

    const regPaidNow = Math.min(appliedRegFee, data.paidAmount);
    const subPaidNow = Math.max(0, data.paidAmount - regPaidNow);
    const balanceDue = Math.max(0, grandTotal - data.paidAmount);

    const joiningDate = data.joiningDate ?? new Date();
    const startDate = data.startDate ?? joiningDate;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + data.durationDays);

    const tempPassword =
      data.createPortalAccount && !existingUser
        ? generateTemporaryPassword(12)
        : null;

    const result = await prisma.$transaction(async (tx) => {
      const memberCode = await generateNextMemberCode(
        tx,
        tenantId,
        branch.tenant.name
      );

      const member = await tx.member.create({
        data: {
          tenantId,
          branchId,
          memberCode,
          name: data.name,
          phone: data.phone,
          email: normalizedEmail,
          emergencyPhone: data.emergencyPhone?.trim() || null,
          gender: data.gender,
          joiningDate,
          assignedTrainer: data.assignedTrainer?.trim() || null,
          regFeePaid: appliedRegFee > 0 ? regPaidNow >= appliedRegFee : false,
          regFeeAmount: appliedRegFee,
          status: MemberStatus.ACTIVE,
          notes: data.notes?.trim() || null,
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          tenantId,
          branchId,
          memberId: member.id,
          packageName: data.packageName,
          startDate,
          endDate,
          totalFee: data.packageFee,
          discount: data.discount,
          paidAmount: subPaidNow,
          balanceDue,
          promisedDueDate:
            balanceDue > 0 ? (data.promisedDueDate ?? null) : null,
          status:
            balanceDue > 0
              ? SubscriptionStatus.PARTIAL_DUES
              : SubscriptionStatus.ACTIVE,
        },
      });

      const transactions = [];

      if (regPaidNow > 0) {
        const regTxnCode = await generateNextTxnCode(tx, tenantId);
        const regTxn = await tx.transaction.create({
          data: {
            tenantId,
            branchId,
            txnCode: regTxnCode,
            type: TransactionType.REGISTRATION,
            amount: regPaidNow,
            paymentMethod: data.paymentMethod,
            referenceId: member.id,
            description: `${member.name} (${member.memberCode}) — One-Time Admission Fee`,
            createdById: user.id,
          },
        });
        transactions.push(regTxn);
      }

      if (subPaidNow > 0) {
        const subTxnCode = await generateNextTxnCode(tx, tenantId);
        const subTxn = await tx.transaction.create({
          data: {
            tenantId,
            branchId,
            txnCode: subTxnCode,
            type: TransactionType.SUBSCRIPTION,
            amount: subPaidNow,
            paymentMethod: data.paymentMethod,
            referenceId: subscription.id,
            description: `${member.name} (${member.memberCode}) — ${data.packageName}`,
            createdById: user.id,
          },
        });
        transactions.push(subTxn);
      }

      let portalUser: {
        id: string;
        email: string;
        mustChangePassword: boolean;
      } | null = null;

      if (data.createPortalAccount && normalizedEmail) {
        const userRecord = existingUser
          ? existingUser
          : await tx.user.create({
              data: {
                name: member.name,
                email: normalizedEmail,
                phone: member.phone,
                passwordHash: hashPassword(tempPassword!),
                mustChangePassword: true,
                emailVerified: true,
                isActive: true,
              },
              select: { id: true, email: true, name: true },
            });

        await tx.tenantMembership.create({
          data: {
            userId: userRecord.id,
            tenantId,
            branchId,
            role: UserRole.MEMBER,
            shiftAccess:
              member.gender === Gender.FEMALE
                ? "Morning Ladies"
                : "Evening Gents",
            isActive: true,
            memberId: member.id,
            permissions: {
              selfCheckIn: true,
              viewReceipts: true,
              viewAnnouncements: true,
            },
          },
        });

        portalUser = {
          id: userRecord.id,
          email: userRecord.email,
          mustChangePassword: !existingUser,
        };
      }

      return { member, subscription, transactions, portalUser };
    });

    let emailDelivery = null;
    if (result.portalUser && normalizedEmail) {
      if (existingUser) {
        emailDelivery = await sendWorkspaceLinkedEmail({
          to: normalizedEmail,
          recipientName: result.member.name,
          gymName: branch.tenant.name,
          branchName: branch.name,
          roleLabel: "Member Portal",
        });
      } else if (tempPassword) {
        emailDelivery = await sendWelcomeEmail({
          to: normalizedEmail,
          recipientName: result.member.name,
          gymName: branch.tenant.name,
          branchName: branch.name,
          temporaryPassword: tempPassword,
          roleLabel: "Member Portal",
        });
      }
    }

    return NextResponse.json(
      {
        member: result.member,
        subscription: result.subscription,
        transactions: result.transactions,
        portalUser: result.portalUser,
        emailDelivery,
        receiptSummary: {
          packageFee: data.packageFee,
          regFee: appliedRegFee,
          discount: data.discount,
          grandTotal,
          paidToday: data.paidAmount,
          balanceDue,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
