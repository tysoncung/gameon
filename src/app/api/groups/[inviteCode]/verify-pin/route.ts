import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Group } from "@/lib/models";
import { requireAdminPin } from "@/lib/pin";

// POST /api/groups/[inviteCode]/verify-pin - check an admin PIN to unlock the dashboard
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ inviteCode: string }> }
) {
  try {
    await connectDB();
    const { inviteCode } = await params;
    const { pin } = await req.json();

    if (!pin) {
      return NextResponse.json({ error: "Admin PIN required" }, { status: 400 });
    }

    const group = await Group.findOne({ inviteCode }).select("+adminPin").lean();
    if (!group) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const denied = await requireAdminPin(req, group, pin);
    if (denied) return denied;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Verify PIN error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
