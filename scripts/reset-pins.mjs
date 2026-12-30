// Gives groups a new admin PIN.
//
//   node --env-file=.env.local scripts/reset-pins.mjs                 list groups, change nothing
//   node --env-file=.env.local scripts/reset-pins.mjs --group <code>  new PIN for one group
//   node --env-file=.env.local scripts/reset-pins.mjs --all           new PIN for every group still on an old one
//
// New PINs are shown once, here, and can't be read back later.

import { randomBytes, randomInt, scryptSync } from "node:crypto";
import mongoose from "mongoose";

const args = process.argv.slice(2);
const all = args.length === 1 && args[0] === "--all";
const code = args.length === 2 && args[0] === "--group" ? args[1] : null;
if (args.length > 0 && !all && !code) {
  console.error("Use --group <invite code>, --all, or nothing to list the groups.");
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is not set.");
  process.exit(1);
}

// Same format as hashPin in src/lib/pin.ts: change both together.
function hashPin(pin) {
  const salt = randomBytes(16);
  const key = scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 });
  return ["scrypt", salt.toString("base64url"), key.toString("base64url")].join("$");
}

const newPin = () => String(randomInt(10 ** 8)).padStart(8, "0");
const needsPin = (group) => !String(group.adminPin).startsWith("scrypt$");

await mongoose.connect(process.env.MONGODB_URI);
try {
  const db = mongoose.connection.db;
  const groups = db.collection("groups");

  if (!all && !code) {
    for (const group of await groups.find().sort({ createdAt: 1 }).toArray()) {
      const [lastGame] = await db
        .collection("games")
        .find({ groupId: group._id })
        .sort({ date: -1 })
        .limit(1)
        .toArray();
      const players = await db.collection("players").countDocuments({ groupId: group._id });
      console.log(
        [
          needsPin(group) ? "NEEDS NEW PIN" : "ok           ",
          group.inviteCode,
          group.name,
          `last game ${lastGame?.date ?? "none"}`,
          `${players} WhatsApp players`,
        ].join("  ")
      );
    }
  } else {
    const chosen = code
      ? await groups.find({ inviteCode: code }).toArray()
      : (await groups.find().sort({ createdAt: 1 }).toArray()).filter(needsPin);
    if (code && chosen.length === 0) {
      console.error(`No group has the invite code ${code}.`);
      process.exitCode = 1;
    }
    for (const group of chosen) {
      const pin = newPin();
      await groups.updateOne({ _id: group._id }, { $set: { adminPin: hashPin(pin) } });
      console.log(`${group.inviteCode}  ${group.name}  new PIN: ${pin}`);
    }
  }
} finally {
  await mongoose.disconnect();
}
