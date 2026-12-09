import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/client";
import { requireAuth, requirePermission } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const shiftSlotSchema = z.object({
  label: z.string().trim().max(60).optional(),
  start: z.string().regex(hhmmRegex, "Use 24-hour HH:MM format."),
  end: z.string().regex(hhmmRegex, "Use 24-hour HH:MM format."),
  policy: z.enum(["LADIES_ONLY", "GENTS_ONLY", "MIXED"]),
});

const gymPackageSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  name: z.string().trim().min(2).max(120),
  fee: z.coerce.number().int().min(0).max(1000000),
  days: z.coerce.number().int().min(1).max(3650),
});

const weeklyTimingsSchema = z.object({
  timezone: z.string().trim().min(2).max(60).default("Asia/Karachi"),
  enforceGenderShifts: z.boolean().optional(),
  attendanceFullScreen: z.boolean().optional(),
  packages: z.array(gymPackageSchema).min(1).max(50).optional(),
  mondayToSaturday: z
    .object({
      morning: shiftSlotSchema.optional(),
      evening: shiftSlotSchema.optional(),
    })
    .optional(),
  sunday: z
    .object({
      status: z.enum(["CLOSED", "REDUCED", "REGULAR"]).default("CLOSED"),
      note: z.string().trim().max(200).optional(),
      morning: shiftSlotSchema.optional(),
      evening: shiftSlotSchema.optional(),
    })
    .optional(),
});

const updateBranchSchema = z.object({
  branchId: z.string().min(1).optional(),
  gymName: z.string().trim().min(2).max(120).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().min(3).max(250).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  whatsappNumber: z.string().trim().min(6).max(30).optional(),
  defaultRegFee: z.coerce.number().int().min(0).optional(),
  enforceGenderShifts: z.boolean().optional(),
  packages: z.array(gymPackageSchema).min(1).max(50).optional(),
  weeklyTimings: weeklyTimingsSchema.optional(),
  markOnboardingComplete: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requireAuth({ requestedBranchId });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            ownerName: true,
            email: true,
            phone: true,
            logoUrl: true,
            onboardingCompleted: true,
          },
        },
      },
    });

    if (!branch) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }

    return NextResponse.json({ branch });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await parseJsonBody(request, updateBranchSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requirePermission("manageSettings", {
      requestedBranchId: data.branchId,
    });
    if (!auth.ok) return auth.response;

    const { tenantId, branchId } = auth.ctx;

    const updated = await prisma.$transaction(async (tx) => {
      if (data.gymName !== undefined || data.markOnboardingComplete) {
        await tx.tenant.update({
          where: { id: tenantId },
          data: {
            ...(data.gymName !== undefined ? { name: data.gymName } : {}),
            ...(data.markOnboardingComplete ? { onboardingCompleted: true } : {}),
          },
        });
      }

      let nextWeeklyTimings: Record<string, unknown> | undefined;
      if (data.weeklyTimings !== undefined || data.packages !== undefined) {
        const existingBranch = await tx.branch.findFirst({
          where: { id: branchId, tenantId },
          select: { weeklyTimings: true },
        });
        const baseTimings =
          existingBranch?.weeklyTimings &&
          typeof existingBranch.weeklyTimings === "object" &&
          !Array.isArray(existingBranch.weeklyTimings)
            ? (existingBranch.weeklyTimings as Record<string, unknown>)
            : {};

        const incomingTimings = (data.weeklyTimings ?? {}) as Record<
          string,
          unknown
        >;
        const rawPackages = data.packages ?? data.weeklyTimings?.packages;
        const normalizedPackages = rawPackages
          ? rawPackages.map((pkg, idx) => ({
              id:
                pkg.id?.trim() ||
                `pkg-${pkg.name
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "")
                  .slice(0, 32)}-${idx + 1}`,
              name: pkg.name.trim(),
              fee: pkg.fee,
              days: pkg.days,
            }))
          : undefined;

        nextWeeklyTimings = {
          ...baseTimings,
          ...incomingTimings,
          ...(normalizedPackages !== undefined
            ? { packages: normalizedPackages }
            : {}),
        };
      }

      return tx.branch.update({
        where: { id: branchId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.city !== undefined ? { city: data.city } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.whatsappNumber !== undefined
            ? { whatsappNumber: data.whatsappNumber }
            : {}),
          ...(data.defaultRegFee !== undefined
            ? { defaultRegFee: data.defaultRegFee }
            : {}),
          ...(data.enforceGenderShifts !== undefined
            ? { enforceGenderShifts: data.enforceGenderShifts }
            : {}),
          ...(nextWeeklyTimings !== undefined
            ? {
                weeklyTimings: nextWeeklyTimings as Prisma.InputJsonValue,
              }
            : {}),
        },
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              ownerName: true,
              email: true,
              phone: true,
              logoUrl: true,
            },
          },
        },
      });
    });

    return NextResponse.json({ branch: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
