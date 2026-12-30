import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Group, Game } from "@/lib/models";
import { requireAdminPin } from "@/lib/pin";

// POST /api/games - create a game
export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json();
    const { inviteCode, pin, date, time, location, capacity, recurring, minPlayers, cutoffTime } = body;

    if (!inviteCode || !pin || !date) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const group = await Group.findOne({ inviteCode: String(inviteCode) }).select("+adminPin");
    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    const denied = await requireAdminPin(req, group, pin);
    if (denied) return denied;

    await Game.create({
      groupId: group._id,
      date,
      time: time || "10:00",
      location: location || group.location || "",
      capacity: capacity || group.defaultCapacity,
      status: "open",
      minPlayers: minPlayers || 0,
      cutoffTime: cutoffTime || null,
      recurring: !!recurring,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/games error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
