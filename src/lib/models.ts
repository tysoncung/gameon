import mongoose, { Schema, Document, Model } from "mongoose";

// --- Group ---
export interface IGroup extends Document {
  name: string;
  sport: string;
  defaultCapacity: number;
  location: string;
  inviteCode: string;
  adminPin: string; // not loaded unless a query asks with .select("+adminPin")
  isPublic: boolean;
  timezone: string; // e.g. "Australia/Perth"
  createdAt: Date;
}

const GroupSchema = new Schema<IGroup>({
  name: { type: String, required: true },
  sport: { type: String, required: true },
  defaultCapacity: { type: Number, required: true, default: 10 },
  location: { type: String, default: "" },
  inviteCode: { type: String, required: true, unique: true },
  adminPin: { type: String, required: true, select: false },
  isPublic: { type: Boolean, default: false },
  timezone: { type: String, required: true, default: "Australia/Perth" },
  createdAt: { type: Date, default: Date.now },
});

// --- Game ---
export interface IGame extends Document {
  groupId: mongoose.Types.ObjectId;
  date: string;
  time: string;
  location: string;
  capacity: number;
  status: "draft" | "open" | "confirmed" | "completed" | "cancelled";
  minPlayers: number;
  cutoffTime?: string;
  recurring: boolean;
  createdAt: Date;
}

const GameSchema = new Schema<IGame>({
  groupId: { type: Schema.Types.ObjectId, ref: "Group", required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  location: { type: String, default: "" },
  capacity: { type: Number, required: true },
  status: { type: String, enum: ["draft", "open", "confirmed", "completed", "cancelled"], default: "open" },
  minPlayers: { type: Number, default: 0 },
  cutoffTime: { type: String, default: null },
  recurring: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

// --- Rsvp ---
export interface IRsvp extends Document {
  gameId: mongoose.Types.ObjectId;
  playerName: string;
  playerPhone: string | null;
  status: "in" | "out" | "maybe";
  guests: number;
  waitlistPosition: number | null;
  addedBy: string | null;
  createdAt: Date;
}

const RsvpSchema = new Schema<IRsvp>({
  gameId: { type: Schema.Types.ObjectId, ref: "Game", required: true },
  playerName: { type: String, required: true },
  playerPhone: { type: String, default: null },
  status: { type: String, enum: ["in", "out", "maybe"], required: true },
  guests: { type: Number, default: 0 },
  waitlistPosition: { type: Number, default: null },
  addedBy: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
});

RsvpSchema.index({ gameId: 1, playerName: 1 }, { unique: true });

// --- Player ---
export interface IPlayer extends Document {
  phone: string;
  name: string;
  groupId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const PlayerSchema = new Schema<IPlayer>({
  phone: { type: String, required: true },
  name: { type: String, required: true },
  groupId: { type: Schema.Types.ObjectId, ref: "Group", required: true },
  createdAt: { type: Date, default: Date.now },
});

PlayerSchema.index({ phone: 1, groupId: 1 }, { unique: true });

// --- Reminder ---
export interface IReminder extends Document {
  gameId: mongoose.Types.ObjectId;
  reminderType: "24h" | "2h";
  sentAt: Date;
}

const ReminderSchema = new Schema<IReminder>({
  gameId: { type: Schema.Types.ObjectId, ref: "Game", required: true },
  reminderType: { type: String, enum: ["24h", "2h"], required: true },
  sentAt: { type: Date, default: Date.now },
});

// --- OptOut ---
export interface IOptOut extends Document {
  phone: string;
  groupId: mongoose.Types.ObjectId | null;
  optedOutAt: Date;
}

const OptOutSchema = new Schema<IOptOut>({
  phone: { type: String, required: true },
  // null = opted out globally (from all groups)
  groupId: { type: Schema.Types.ObjectId, ref: "Group", default: null },
  optedOutAt: { type: Date, default: Date.now },
});

OptOutSchema.index({ phone: 1, groupId: 1 }, { unique: true });
OptOutSchema.index({ phone: 1 });

// --- Profile ---
export interface IProfile extends Document {
  name: string;
  phone: string | null;
  bio: string;
  location: string;
  sports: {
    name: string;
    skill: "beginner" | "intermediate" | "advanced" | "pro";
  }[];
  availability: string[];
  gamesPlayed: number;
  gamesNoShow: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProfileSchema = new Schema<IProfile>({
  name: { type: String, required: true },
  phone: { type: String, default: null, sparse: true },
  bio: { type: String, default: "" },
  location: { type: String, default: "" },
  sports: [{
    name: { type: String, required: true },
    skill: { type: String, enum: ["beginner", "intermediate", "advanced", "pro"], default: "intermediate" },
  }],
  availability: [{ type: String }],
  gamesPlayed: { type: Number, default: 0 },
  gamesNoShow: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

ProfileSchema.index({ name: 1 });
ProfileSchema.index({ phone: 1 }, { unique: true, sparse: true });
ProfileSchema.index({ "sports.name": 1 });

// --- PinAttempt ---
// Counts admin PIN guesses per group, and per visitor to a group
export interface IPinAttempt {
  _id: string;
  count: number;
  resetAt: Date;
}

const PinAttemptSchema = new Schema<IPinAttempt>({
  _id: { type: String, required: true },
  count: { type: Number, required: true },
  resetAt: { type: Date, required: true },
});

// MongoDB deletes a counter once its window has ended
PinAttemptSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

// --- Indexes ---

// Group: lookup by inviteCode (unique already), filter by isPublic + sport
GroupSchema.index({ isPublic: 1, sport: 1 });

// Game: lookup by groupId + sort by date/time, filter by status + date range
GameSchema.index({ groupId: 1, date: 1, time: 1 });
GameSchema.index({ status: 1, date: 1 });
GameSchema.index({ groupId: 1, status: 1 });

// Rsvp: lookup by gameId + status (already has unique on gameId+playerName)
RsvpSchema.index({ gameId: 1, status: 1, waitlistPosition: 1 });

// Player: lookup by groupId
PlayerSchema.index({ groupId: 1 });

// Reminder: lookup by gameId + type to check duplicates
ReminderSchema.index({ gameId: 1, reminderType: 1 }, { unique: true });

// Export models (handle hot-reload in dev)
export const Group: Model<IGroup> = mongoose.models.Group || mongoose.model<IGroup>("Group", GroupSchema);
export const Game: Model<IGame> = mongoose.models.Game || mongoose.model<IGame>("Game", GameSchema);
export const Rsvp: Model<IRsvp> = mongoose.models.Rsvp || mongoose.model<IRsvp>("Rsvp", RsvpSchema);
export const Player: Model<IPlayer> = mongoose.models.Player || mongoose.model<IPlayer>("Player", PlayerSchema);
export const Reminder: Model<IReminder> = mongoose.models.Reminder || mongoose.model<IReminder>("Reminder", ReminderSchema);
export const Profile: Model<IProfile> = mongoose.models.Profile || mongoose.model<IProfile>("Profile", ProfileSchema);
export const OptOut: Model<IOptOut> = mongoose.models.OptOut || mongoose.model<IOptOut>("OptOut", OptOutSchema);
export const PinAttempt: Model<IPinAttempt> = mongoose.models.PinAttempt || mongoose.model<IPinAttempt>("PinAttempt", PinAttemptSchema);
