import { NextResponse } from "next/server";
import { z } from "zod";
import { Gender, UserRole } from "@/app/generated/prisma/client";
import {
  generateTemporaryPassword,
  hashPassword,
  requirePermission,
} from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { sendWelcomeEmail, sendWorkspaceLinkedEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const createMemberAccountSchema = z.object({
  branchId: z.string().min(1).optional(),
  email: z.string().trim().email("Valid email address is required.").optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const body = await parseJsonBody(request, createMemberAccountSchema);
    if (!body.ok) return body.response;

    const auth = await requirePermission("registerMembers", {
      requestedBranchId: body.data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;
    const { id } = await context.params;

    const member = await prisma.member.findFirst({
      where: { id, tenantId, branchId },
      include: {
        tenant: { select: { name: true } },
        branch: { select: { name: true } },
        membership: { select: { id: true } },
      },
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (member.membership) {
      return NextResponse.json(
        { error: "This member already has a portal account." },
        { status: 409 }
      );
    }

    const resolvedEmail = (body.data.email ?? member.email ?? "")
      .trim()
      .toLowerCase();

    if (!resolvedEmail) {
      return NextResponse.json(
        { error: "Member email address is required to create a portal account." },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: resolvedEmail },
      include: {
        memberships: {
          where: { tenantId, role: UserRole.MEMBER },
          select: { id: true },
        },
      },
    });

    if (existingUser && existingUser.memberships.length > 0) {
      return NextResponse.json(
        {
          error:
            "A member portal account with this email already exists in this gym.",
        },
        { status: 409 }
      );
    }

    const tempPassword = existingUser ? null : generateTemporaryPassword(12);

    const created = await prisma.$transaction(async (tx) => {
      if (member.email !== resolvedEmail) {
        await tx.member.update({
          where: { id: member.id },
          data: { email: resolvedEmail },
        });
      }

      const userRecord = existingUser
        ? existingUser
        : await tx.user.create({
            data: {
              name: member.name,
              email: resolvedEmail,
              phone: member.phone,
              passwordHash: hashPassword(tempPassword!),
              mustChangePassword: true,
              emailVerified: true,
              isActive: true,
            },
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

      return {
        id: userRecord.id,
        email: userRecord.email,
        mustChangePassword: !existingUser,
        isActive: true,
        lastLoginAt: userRecord.lastLoginAt,
      };
    });

    const emailDelivery = existingUser
      ? await sendWorkspaceLinkedEmail({
          to: resolvedEmail,
          recipientName: member.name,
          gymName: member.tenant.name,
          branchName: member.branch.name,
          roleLabel: "Member Portal",
        })
      : await sendWelcomeEmail({
          to: resolvedEmail,
          recipientName: member.name,
          gymName: member.tenant.name,
          branchName: member.branch.name,
          temporaryPassword: tempPassword!,
          roleLabel: "Member Portal",
        });

    return NextResponse.json({
      userAccount: created,
      linkedExistingUser: Boolean(existingUser),
      emailDelivery,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
