import type { IGroup, IProfile, IRsvp } from "./models";

// What the API may send to a browser. Each function lists the fields that are safe,
// so a field added to a model later stays private until someone adds it here.

export function publicGroup(group: Pick<IGroup, "_id" | "name" | "sport" | "defaultCapacity" | "location" | "inviteCode" | "isPublic" | "timezone">) {
  return {
    _id: group._id,
    name: group.name,
    sport: group.sport,
    defaultCapacity: group.defaultCapacity,
    location: group.location,
    inviteCode: group.inviteCode,
    isPublic: group.isPublic,
    timezone: group.timezone,
  };
}

/** Leaves out playerPhone. */
export function publicRsvp(rsvp: Pick<IRsvp, "_id" | "gameId" | "playerName" | "status" | "guests" | "waitlistPosition" | "addedBy" | "createdAt">) {
  return {
    _id: rsvp._id,
    gameId: rsvp.gameId,
    playerName: rsvp.playerName,
    status: rsvp.status,
    guests: rsvp.guests,
    waitlistPosition: rsvp.waitlistPosition,
    addedBy: rsvp.addedBy,
    createdAt: rsvp.createdAt,
  };
}

/** Leaves out phone. */
export function publicProfile(profile: Pick<IProfile, "_id" | "name" | "bio" | "location" | "sports" | "availability" | "gamesPlayed" | "gamesNoShow" | "createdAt" | "updatedAt">) {
  return {
    _id: profile._id,
    name: profile.name,
    bio: profile.bio,
    location: profile.location,
    sports: profile.sports,
    availability: profile.availability,
    gamesPlayed: profile.gamesPlayed,
    gamesNoShow: profile.gamesNoShow,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}
