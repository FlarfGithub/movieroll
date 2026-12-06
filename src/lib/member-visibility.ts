import type { Prisma } from "@/generated/prisma/client"

export const activeMember = { isActive: true, isBanned: false } as const

// Blocks apply in both directions. Mutes are personal and only affect discovery.
export function visibleMember(viewerId?: string, omitMuted = false): Prisma.UserWhereInput {
  return {
    ...activeMember,
    ...(viewerId ? {
      restrictions: { none: { targetId: viewerId, kind: "BLOCK" } },
      restrictedBy: { none: { ownerId: viewerId, kind: omitMuted ? { in: ["BLOCK", "MUTE"] } : "BLOCK" } },
    } : {}),
  }
}

export function watchlistMember(viewerId?: string): Prisma.UserWhereInput {
  return { ...visibleMember(viewerId), OR: [{ watchlistPrivate: false }, ...(viewerId ? [{ id: viewerId }] : [])] }
}
