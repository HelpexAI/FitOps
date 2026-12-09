import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";

export const SUPER_ADMIN_COOKIE_NAME = "fitops_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface SuperAdminPayload {
  sub: string;
  username: string;
  name: string;
}

function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ??
    "fitops-dev-fallback-secret-do-not-use-in-production-32b";
  return new TextEncoder().encode(secret);
}

export async function signSuperAdminToken(
  payload: SuperAdminPayload
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setAudience("fitops-super-admin")
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecretKey());
}

export async function verifySuperAdminToken(
  token: string
): Promise<SuperAdminPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      audience: "fitops-super-admin",
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.username !== "string" ||
      typeof payload.name !== "string"
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      username: payload.username,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

export function setSuperAdminCookie(response: NextResponse, token: string): void {
  response.cookies.set(SUPER_ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSuperAdminCookie(response: NextResponse): void {
  response.cookies.set(SUPER_ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function requireSuperAdmin(): Promise<
  | {
      ok: true;
      admin: {
        id: string;
        username: string;
        name: string;
        lastLoginAt: Date | null;
      };
    }
  | { ok: false; response: NextResponse }
> {
  const headerStore = await headers();
  const authHeader = headerStore.get("authorization");
  let token: string | undefined;

  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(SUPER_ADMIN_COOKIE_NAME)?.value;
  }

  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Super admin authentication required." },
        { status: 401 }
      ),
    };
  }

  const verified = await verifySuperAdminToken(token);
  if (!verified) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid or expired super admin session." },
        { status: 401 }
      ),
    };
  }

  const admin = await prisma.superAdmin.findUnique({
    where: { id: verified.sub },
    select: {
      id: true,
      username: true,
      name: true,
      isActive: true,
      lastLoginAt: true,
    },
  });

  if (!admin || !admin.isActive) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Super admin account is disabled." },
        { status: 401 }
      ),
    };
  }

  return {
    ok: true,
    admin: {
      id: admin.id,
      username: admin.username,
      name: admin.name,
      lastLoginAt: admin.lastLoginAt,
    },
  };
}
