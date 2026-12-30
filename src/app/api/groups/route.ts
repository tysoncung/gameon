import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Group } from "@/lib/models";
import { hashPin } from "@/lib/pin";
import { publicGroup } from "@/lib/public-data";
import { generateInviteCode, MIN_PIN_LENGTH } from "@/lib/utils";

// GET /api/groups - list public groups. Private groups are reached by invite code only.
export async function GET() {
  try {
    await connectDB();
    const groups = await Group.find({ isPublic: true }).sort({ createdAt: -1 }).lean();
    return NextResponse.json(groups.map(publicGroup));
  } catch (err) {
    console.error("GET /api/groups error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// POST /api/groups - create a group
export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json();
    const { name, sport, defaultCapacity, location, pin, isPublic } = body;

    if (!name || typeof pin !== "string" || pin.length < MIN_PIN_LENGTH) {
      return NextResponse.json(
        { error: `Name and PIN (${MIN_PIN_LENGTH}+ characters) required` },
        { status: 400 }
      );
    }

    const inviteCode = generateInviteCode();
    const group = await Group.create({
      name,
      sport: sport || "Soccer",
      defaultCapacity: defaultCapacity || 10,
      location: location || "",
      inviteCode,
      adminPin: await hashPin(pin),
      isPublic: isPublic !== false,
    });

    return NextResponse.json({ inviteCode: group.inviteCode });
  } catch (err) {
    console.error("POST /api/groups error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
