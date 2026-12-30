import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PinAttempt } from "./models";

// Server only. Never import this file from a "use client" component.

// Stored as scrypt$<salt>$<key>, both base64url.
// scripts/reset-pins.mjs writes the same format: change both together.
const PREFIX = "scrypt";
const KEY_LENGTH = 32;
const SCRYPT_OPTIONS: ScryptOptions = { N: 16384, r: 8, p: 1 };

// Wrong guesses allowed before a group's PIN stops being checked for a while.
// Counted in the database, so the limit holds across server instances.
const PER_VISITOR = { limit: 10, windowMs: 15 * 60_000 };
const PER_GROUP = { limit: 100, windowMs: 60 * 60_000 };

function derive(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(pin, salt, KEY_LENGTH, SCRYPT_OPTIONS, (err, key) =>
      err ? reject(err) : resolve(key)
    );
  });
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pin, salt);
  return [PREFIX, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/** False for PINs saved before the scrypt format. Those were exposed and must be replaced. */
export function isCurrentPinHash(stored: string | undefined): boolean {
  return typeof stored === "string" && stored.startsWith(`${PREFIX}$`);
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [prefix, salt, key] = stored.split("$");
  if (prefix !== PREFIX || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await derive(pin, Buffer.from(salt, "base64url"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Add one attempt to a counter, starting a new window if the last one ended. */
async function countAttempt(key: string, windowMs: number): Promise<number> {
  const now = new Date();
  const open = { $gt: ["$resetAt", now] };
  const update = () =>
    PinAttempt.findOneAndUpdate(
      { _id: key },
      [
        {
          $set: {
            count: { $cond: [open, { $add: ["$count", 1] }, 1] },
            resetAt: { $cond: [open, "$resetAt", new Date(now.getTime() + windowMs)] },
          },
        },
      ],
      { upsert: true, new: true }
    ).lean();

  try {
    return (await update())!.count;
  } catch (err) {
    // Two first attempts at the same moment: one creates the counter, the other retries.
    if ((err as { code?: number }).code === 11000) return (await update())!.count;
    throw err;
  }
}

/**
 * Check a group's admin PIN. Returns null if it is right, or the response to send back.
 * Load the group with `.select("+adminPin")`.
 */
export async function requireAdminPin(
  req: NextRequest,
  group: { _id: { toString(): string }; adminPin: string },
  pin: unknown
): Promise<NextResponse | null> {
  if (!isCurrentPinHash(group.adminPin)) {
    return NextResponse.json(
      { error: "This group needs a new admin PIN. Please ask the GameOn team for one." },
      { status: 403 }
    );
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const visitorKey = `${group._id}:${ip}`;
  const groupKey = `${group._id}`;

  // Count first and check after, so a burst of parallel guesses can't slip through.
  if ((await countAttempt(visitorKey, PER_VISITOR.windowMs)) > PER_VISITOR.limit) {
    return tooManyAttempts();
  }
  if ((await countAttempt(groupKey, PER_GROUP.windowMs)) > PER_GROUP.limit) {
    return tooManyAttempts();
  }

  if (typeof pin !== "string" || !(await verifyPin(pin, group.adminPin))) {
    return NextResponse.json({ error: "Invalid PIN" }, { status: 403 });
  }

  // A right PIN doesn't use up any guesses.
  await Promise.all([
    PinAttempt.deleteOne({ _id: visitorKey }),
    PinAttempt.updateOne({ _id: groupKey, count: { $gt: 0 } }, { $inc: { count: -1 } }),
  ]);
  return null;
}

function tooManyAttempts() {
  return NextResponse.json(
    { error: "Too many PIN attempts. Please try again later." },
    { status: 429 }
  );
}
