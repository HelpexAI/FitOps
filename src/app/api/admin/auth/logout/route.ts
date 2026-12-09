import { NextResponse } from "next/server";
import { clearSuperAdminCookie } from "@/lib/super-admin-auth";

export async function POST() {
  const response = NextResponse.json({ success: true });
  clearSuperAdminCookie(response);
  return response;
}
