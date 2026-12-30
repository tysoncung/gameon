import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { OptOut, Group, Player } from "@/lib/models";
import { requireAdminPin } from "@/lib/pin";

// GET /api/optouts?groupId=xxx&pin=xxx
// Returns the group's own players who opted out (admin only)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const groupId = searchParams.get("groupId");
  const pin = searchParams.get("pin");

  if (!groupId || !pin) {
    return NextResponse.json({ error: "groupId and pin required" }, { status: 400 });
  }

  try {
    await connectDB();

    const group = await Group.findById(groupId).select("+adminPin").lean();
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    const denied = await requireAdminPin(req, group, pin);
    if (denied) return denied;

    // A global opt-out (groupId: null) can be anyone's, so only show this group's players.
    // Otherwise anyone could create a group and read every opted-out number.
    const phones = await Player.find({ groupId }).distinct("phone");
    const optOuts = await OptOut.find({
      $or: [{ groupId: null, phone: { $in: phones } }, { groupId }],
    })
      .sort({ optedOutAt: -1 })
      .lean();

    return NextResponse.json({
      optOuts: optOuts.map((o) => ({
        _id: o._id.toString(),
        phone: o.phone,
        scope: o.groupId ? "group" : "global",
        optedOutAt: o.optedOutAt,
      })),
    });
  } catch (err) {
    console.error("OptOut GET error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// DELETE /api/optouts
// Re-subscribes a player (removes their opt-out)
export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const { phone, groupId, pin } = body;

    if (typeof phone !== "string" || !phone || !groupId || !pin) {
      return NextResponse.json({ error: "phone, groupId, and pin required" }, { status: 400 });
    }

    await connectDB();

    const group = await Group.findById(groupId).select("+adminPin").lean();
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    const denied = await requireAdminPin(req, group, pin);
    if (denied) return denied;

    // Only undo a global opt-out for one of this group's own players
    const isPlayer = await Player.exists({ groupId, phone });
    await OptOut.deleteMany({
      phone,
      groupId: isPlayer ? { $in: [null, groupId] } : groupId,
    });

    return NextResponse.json({ success: true, message: `${phone} re-subscribed` });
  } catch (err) {
    console.error("OptOut DELETE error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
