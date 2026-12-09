import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { requireSuperAdmin } from "@/lib/super-admin-auth";

export async function GET() {
  try {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return auth.response;

    return NextResponse.json({ admin: auth.admin });
  } catch (error) {
    return handleApiError(error);
  }
}
