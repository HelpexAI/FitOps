import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AnnouncementAudience,
  Gender,
  Prisma,
  UserRole,
} from "@/app/generated/prisma/client";
import { requireAuth, requirePermission } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const createAnnouncementSchema = z.object({
  branchId: z.string().min(1).optional(),
  title: z.string().trim().min(2, "Notice title is required.").max(160),
  body: z.string().trim().min(2, "Message body is required.").max(2000),
  targetAudience: z
    .nativeEnum(AnnouncementAudience)
    .default(AnnouncementAudience.ALL),
  isPinned: z.boolean().default(false),
  expiresAt: z.coerce.date().optional().nullable(),
});

const updateAnnouncementSchema = z.object({
  id: z.string().min(1, "Announcement id is required."),
  branchId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  body: z.string().trim().min(2).max(2000).optional(),
  targetAudience: z.nativeEnum(AnnouncementAudience).optional(),
  isPinned: z.boolean().optional(),
  expiresAt: z.coerce.date().optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");
    const includeExpired = url.searchParams.get("includeExpired") === "true";

    const auth = await requireAuth({ requestedBranchId });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const now = new Date();

    const where: Prisma.AnnouncementWhereInput = {
      tenantId,
      branchId,
    };

    if (user.role === UserRole.MEMBER) {
      const member = user.memberId
        ? await prisma.member.findFirst({
            where: { id: user.memberId, tenantId, branchId },
            select: { gender: true },
          })
        : null;

      const allowedAudiences: AnnouncementAudience[] = [
        AnnouncementAudience.ALL,
        AnnouncementAudience.MEMBERS_ONLY,
        member?.gender === Gender.FEMALE
          ? AnnouncementAudience.LADIES_SHIFT
          : AnnouncementAudience.GENTS_SHIFT,
      ];

      where.targetAudience = { in: allowedAudiences };
      where.OR = [{ expiresAt: null }, { expiresAt: { gte: now } }];
    } else if (!includeExpired) {
      where.OR = [{ expiresAt: null }, { expiresAt: { gte: now } }];
    }

    const announcements = await prisma.announcement.findMany({
      where,
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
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
      announcements: announcements.map((a) => ({
        ...a,
        createdBy: a.createdBy
          ? {
              id: a.createdBy.id,
              name: a.createdBy.name,
              role: a.createdBy.memberships[0]?.role ?? "STAFF",
            }
          : null,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createAnnouncementSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("postAnnouncements", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;

    const announcement = await prisma.announcement.create({
      data: {
        tenantId,
        branchId,
        title: data.title,
        body: data.body,
        targetAudience: data.targetAudience,
        isPinned: data.isPinned,
        expiresAt: data.expiresAt ?? null,
        createdById: user.id,
      },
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

    return NextResponse.json(
      {
        announcement: {
          ...announcement,
          createdBy: announcement.createdBy
            ? {
                id: announcement.createdBy.id,
                name: announcement.createdBy.name,
                role: announcement.createdBy.memberships[0]?.role ?? "STAFF",
              }
            : null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await parseJsonBody(request, updateAnnouncementSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("postAnnouncements", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;

    const existing = await prisma.announcement.findFirst({
      where: { id: data.id, tenantId, branchId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Announcement not found." },
        { status: 404 }
      );
    }

    const announcement = await prisma.announcement.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.body !== undefined ? { body: data.body } : {}),
        ...(data.targetAudience !== undefined
          ? { targetAudience: data.targetAudience }
          : {}),
        ...(data.isPinned !== undefined ? { isPinned: data.isPinned } : {}),
        ...(data.expiresAt !== undefined ? { expiresAt: data.expiresAt } : {}),
      },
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
      announcement: {
        ...announcement,
        createdBy: announcement.createdBy
          ? {
              id: announcement.createdBy.id,
              name: announcement.createdBy.name,
              role: announcement.createdBy.memberships[0]?.role ?? "STAFF",
            }
          : null,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
