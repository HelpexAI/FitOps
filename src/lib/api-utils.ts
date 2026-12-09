import { randomInt } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@/app/generated/prisma/client";

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: validationErrorResponse(parsed.error),
    };
  }

  return { ok: true, data: parsed.data };
}

export function validationErrorResponse(error: ZodError): NextResponse {
  return NextResponse.json(
    {
      error: "Validation failed.",
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    },
    { status: 400 }
  );
}

export function handleApiError(error: unknown): NextResponse {
  unstable_rethrow(error);
  if (error instanceof ZodError) {
    return validationErrorResponse(error);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "A record with this unique value already exists." },
        { status: 409 }
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json(
        { error: "Requested record was not found." },
        { status: 404 }
      );
    }
  }
  console.error("[FitOps API Error]", error);
  return NextResponse.json(
    { error: "Internal server error." },
    { status: 500 }
  );
}

/**
 * Generates a collision-safe transaction code scoped per tenant.
 */
export async function generateNextTxnCode(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const count = await tx.transaction.count({ where: { tenantId } });
  const seq = 9001 + count;
  const suffix = randomInt(10, 99);
  const candidate = `TXN-${seq}`;
  const exists = await tx.transaction.findUnique({
    where: { tenantId_txnCode: { tenantId, txnCode: candidate } },
    select: { id: true },
  });
  return exists ? `TXN-${seq}-${suffix}` : candidate;
}

/**
 * Derives a 2-character uppercase prefix from a gym name (e.g. "Iron Pulse Fitness" -> "IR").
 */
export function getGymCodePrefix(gymName?: string | null): string {
  const cleaned = (gymName ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (cleaned.length >= 2) return cleaned.slice(0, 2);
  if (cleaned.length === 1) return `${cleaned}G`;
  return "GY";
}

/**
 * Generates sequential member code (<2-letter gym prefix>-<3+ digits>, e.g. IR-026) scoped per tenant.
 */
export async function generateNextMemberCode(
  tx: Prisma.TransactionClient,
  tenantId: string,
  gymName?: string | null
): Promise<string> {
  let resolvedName = gymName;
  if (!resolvedName) {
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    resolvedName = tenant?.name;
  }

  const prefix = getGymCodePrefix(resolvedName);
  const existingRows = await tx.member.findMany({
    where: { tenantId },
    select: { memberCode: true },
  });

  let maxNum = 0;
  for (const row of existingRows) {
    const match = row.memberCode.match(/(\d+)$/);
    if (match) {
      const parsed = Number(match[1]);
      if (!Number.isNaN(parsed) && parsed > maxNum && parsed < 1000) {
        maxNum = parsed;
      }
    }
  }

  const startNum = Math.max(maxNum + 1, existingRows.length + 1);
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = `${prefix}-${String(startNum + attempt).padStart(3, "0")}`;
    const existing = await tx.member.findUnique({
      where: { tenantId_memberCode: { tenantId, memberCode: candidate } },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${prefix}-${String(randomInt(100, 999))}`;
}

/**
 * Generates sequential walk-in pass code (e.g. WLK-007) scoped per branch.
 */
export async function generateNextWalkInCode(
  tx: Prisma.TransactionClient,
  tenantId: string,
  branchId: string
): Promise<string> {
  const count = await tx.walkInEntry.count({ where: { tenantId, branchId } });
  const num = 1 + count;
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = `WLK-${String(num + attempt).padStart(3, "0")}`;
    const existing = await tx.walkInEntry.findUnique({
      where: {
        tenantId_branchId_passCode: { tenantId, branchId, passCode: code },
      },
      select: { id: true },
    });
    if (!existing) return code;
  }
  return `WLK-${Date.now().toString().slice(-5)}`;
}
