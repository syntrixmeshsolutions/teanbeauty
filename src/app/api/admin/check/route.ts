import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";

export async function GET() {
  const auth = await verifyAdminSession();
  return NextResponse.json({ isAdmin: auth.ok });
}
