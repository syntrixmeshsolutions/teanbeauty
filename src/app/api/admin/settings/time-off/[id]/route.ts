import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: timeOffId } = await params;
  const { adminClient } = auth;

  const { error: deleteErr } = await adminClient
    .from("time_off")
    .delete()
    .eq("id", timeOffId);

  if (deleteErr) {
    console.error("Error deleting time off:", deleteErr);
    return NextResponse.json({ error: "Failed to delete closure" }, { status: 500 });
  }

  return NextResponse.json({ success: true, deletedId: timeOffId });
}
