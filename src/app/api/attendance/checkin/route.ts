import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AttendanceSource,
  AttendanceStatus,
  MemberStatus,
  SubscriptionStatus,
  UserRole,
} from "@/app/generated/prisma/client";
import { hasPermission, requireAuth } from "@/lib/auth";
import { handleApiError, parseJsonBody } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { evaluateBranchShift } from "@/lib/shift";

const checkInSchema = z.object({
  branchId: z.string().min(1).optional(),
  memberId: z.string().min(1).optional(),
  memberCode: z.string().trim().min(1).optional(),
  phone: z.string().trim().min(4).optional(),
  query: z.string().trim().min(1).optional(),
  source: z.nativeEnum(AttendanceSource).optional(),
  overrideShift: z.boolean().default(false),
  checkInAt: z.coerce.date().optional(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedBranchId = url.searchParams.get("branchId");

    const auth = await requireAuth({ requestedBranchId });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const isMemberPortal = user.role === UserRole.MEMBER;

    if (!isMemberPortal && !hasPermission(user, "markAttendance")) {
      return NextResponse.json(
        { error: "Missing required permission: markAttendance" },
        { status: 403 }
      );
    }

    if (isMemberPortal && !user.memberId) {
      return NextResponse.json(
        { error: "Member profile not linked to this account." },
        { status: 404 }
      );
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const logs = await prisma.attendance.findMany({
      where: {
        tenantId,
        branchId,
        ...(isMemberPortal ? { memberId: user.memberId! } : {}),
        ...(isMemberPortal ? {} : { checkedInAt: { gte: startOfToday } }),
      },
      orderBy: { checkedInAt: "desc" },
      take: isMemberPortal ? 30 : 100,
      include: {
        member: {
          select: {
            id: true,
            memberCode: true,
            name: true,
            phone: true,
            gender: true,
            status: true,
          },
        },
      },
    });

    return NextResponse.json({
      attendances: logs,
      todayCount: logs.length,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, checkInSchema);
    if (!body.ok) return body.response;

    const data = body.data;
    const auth = await requireAuth({ requestedBranchId: data.branchId });
    if (!auth.ok) return auth.response;

    const { user, tenantId, branchId } = auth.ctx;
    const isMemberPortal = user.role === UserRole.MEMBER;

    if (!isMemberPortal && !hasPermission(user, "markAttendance")) {
      return NextResponse.json(
        { error: "Missing required permission: markAttendance" },
        { status: 403 }
      );
    }

    const effectiveSource: AttendanceSource = isMemberPortal
      ? AttendanceSource.MEMBER_PORTAL
      : (data.source ?? AttendanceSource.KIOSK);

    let member = null;
    if (isMemberPortal) {
      if (!user.memberId) {
        return NextResponse.json(
          { error: "Member profile not linked to this account." },
          { status: 404 }
        );
      }
      member = await prisma.member.findFirst({
        where: { id: user.memberId, tenantId, branchId },
        include: {
          subscriptions: { orderBy: { endDate: "desc" }, take: 1 },
        },
      });
    } else {
      const lookup = data.query ?? data.memberCode ?? data.phone;
      if (!data.memberId && !lookup) {
        return NextResponse.json(
          { error: "Provide memberId, memberCode, phone, or query." },
          { status: 400 }
        );
      }

      const cleanLookup = lookup!.replace(/^#/, "").trim();
      const isDigitsOnly = /^\d+$/.test(cleanLookup);
      const paddedDigits = isDigitsOnly ? cleanLookup.padStart(3, "0") : null;

      if (data.memberId) {
        member = await prisma.member.findFirst({
          where: { tenantId, branchId, id: data.memberId },
          include: {
            subscriptions: { orderBy: { endDate: "desc" }, take: 1 },
          },
        });
      } else {
        // Prioritize exact memberCode or digits suffix match (e.g. "001" -> "IR-001")
        member = await prisma.member.findFirst({
          where: {
            tenantId,
            branchId,
            OR: [
              { memberCode: { equals: cleanLookup, mode: "insensitive" } },
              ...(paddedDigits
                ? [
                    {
                      memberCode: {
                        endsWith: `-${paddedDigits}`,
                        mode: "insensitive" as const,
                      },
                    },
                    {
                      memberCode: {
                        endsWith: `-${cleanLookup}`,
                        mode: "insensitive" as const,
                      },
                    },
                  ]
                : []),
              { phone: { equals: cleanLookup } },
            ],
          },
          include: {
            subscriptions: { orderBy: { endDate: "desc" }, take: 1 },
          },
        });

        if (!member) {
          member = await prisma.member.findFirst({
            where: {
              tenantId,
              branchId,
              phone: { contains: cleanLookup },
            },
            include: {
              subscriptions: { orderBy: { endDate: "desc" }, take: 1 },
            },
          });
        }
      }
    }

    if (!member) {
      return NextResponse.json(
        { error: "No matching member found in this branch." },
        { status: 404 }
      );
    }

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      select: {
        id: true,
        name: true,
        enforceGenderShifts: true,
        weeklyTimings: true,
      },
    });

    if (!branch) {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }

    const now = data.checkInAt ?? new Date();
    const latestSub = member.subscriptions[0] ?? null;

    let status: AttendanceStatus = AttendanceStatus.ALLOWED;
    let allowed = true;
    let reason = "Package active and shift verified.";

    const isSubExpired =
      !latestSub ||
      latestSub.endDate < now ||
      latestSub.status === SubscriptionStatus.EXPIRED ||
      latestSub.status === SubscriptionStatus.CANCELLED ||
      member.status === MemberStatus.EXPIRED ||
      member.status === MemberStatus.SUSPENDED ||
      member.status === MemberStatus.INACTIVE;

    const shiftEval = evaluateBranchShift(
      branch.weeklyTimings,
      branch.enforceGenderShifts,
      member.gender,
      now
    );

    const canOverrideShift =
      data.overrideShift &&
      (user.role === UserRole.OWNER || user.role === UserRole.MANAGER);

    if (isSubExpired) {
      status = AttendanceStatus.BLOCKED_EXPIRED;
      allowed = false;
      reason = latestSub
        ? `Blocked: Membership expired on ${latestSub.endDate.toISOString().slice(0, 10)}.`
        : "Blocked: No active membership subscription found.";
    } else if (!shiftEval.allowed && !canOverrideShift) {
      status = AttendanceStatus.BLOCKED_SHIFT;
      allowed = false;
      reason = shiftEval.reason ?? "Blocked by branch gender-shift policy.";
    } else if (latestSub.balanceDue > 0) {
      status = AttendanceStatus.DUES_WARNING;
      allowed = true;
      reason = `Allowed with Reminder — Pending balance due: Rs. ${latestSub.balanceDue.toLocaleString("en-PK")}.`;
    }

    const attendance = await prisma.attendance.create({
      data: {
        tenantId,
        branchId,
        memberId: member.id,
        source: effectiveSource,
        status,
        note:
          status === AttendanceStatus.ALLOWED && canOverrideShift
            ? `Shift override by ${user.name}`
            : status === AttendanceStatus.ALLOWED
              ? null
              : reason,
        checkedInAt: now,
      },
    });

    const daysRemaining = latestSub
      ? Math.max(
          0,
          Math.ceil(
            (latestSub.endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
          )
        )
      : 0;

    return NextResponse.json(
      {
        allowed,
        status,
        reason,
        shift: shiftEval,
        attendance,
        member: {
          id: member.id,
          memberCode: member.memberCode,
          name: member.name,
          phone: member.phone,
          gender: member.gender,
          status: member.status,
        },
        subscription: latestSub
          ? {
              id: latestSub.id,
              packageName: latestSub.packageName,
              endDate: latestSub.endDate,
              daysRemaining,
              balanceDue: latestSub.balanceDue,
              status: latestSub.status,
            }
          : null,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
