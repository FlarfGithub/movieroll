import { prisma } from "./db"
import { visibleMember, watchlistMember } from "./member-visibility"
import { evidenceVersion, resolveRelatedReports } from "./report-decisions"
import { reportFilters, type ReportFilters } from "./report-filters"
import { removalNotice } from "./content-cases"
import type { Prisma } from "@/generated/prisma/client"

const visible = { isActive: true, isBanned: false } as const
type ProfileKind = "profile-name" | "profile-bio" | "profile-avatar" | "profile-username"
type ReportKind = "roll" | "watchlist" | "post" | ProfileKind
type ProfileContent = { username: string; name: string | null; bio: string | null; avatar: string | null }
function profileContent(kind: string, profile?: ProfileContent | null) {
  if (!profile) return null
  switch (kind) {
    case "profile-name": return profile.name
    case "profile-bio": return profile.bio
    case "profile-avatar": return profile.avatar
    case "profile-username": return profile.username
    default: return null
  }
}
export async function members(query: string, page = 1, viewerId?: string) {
  const rows = await prisma.user.findMany({
    where: { ...visibleMember(viewerId, true), ...(query ? { OR: [{ username: { contains: query } }, { name: { contains: query } }] } : {}) },
    select: { username: true, name: true, bio: true, avatar: true, _count: { select: { followers: { where: { follower: visible } } } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 18, take: 19,
  })
  return { items: rows.slice(0,18), hasNext: rows.length > 18 }
}
export async function followStatus(viewerId: string | undefined, id: string) {
  const [followers, following, relation] = await Promise.all([
    prisma.follow.count({ where: { followingId: id, follower: visible } }),
    prisma.follow.count({ where: { followerId: id, following: visible } }),
    viewerId ? prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewerId, followingId: id } } }) : null,
  ])
  return { followers, following, followed: !!relation }
}
export async function submitReport(userId: string, kind: ReportKind, id: string, reason: string) {
  return prisma.$transaction(async (db) => {
    if (!await db.user.findFirst({ where: { id: userId, ...visible }, select: { id: true } })) return "missing"
    const where = { id, user: visibleMember(userId) }
    const roll = kind === "roll" ? await db.roll.findFirst({ where, select: { userId: true, title: true, user: { select: { username: true } } } }) : null
    const saved = kind === "watchlist" ? await db.watchlistItem.findFirst({ where: { id, user: watchlistMember(userId) }, select: { userId: true, movie: { select: { title: true } }, tvSeries: { select: { name: true } }, user: { select: { username: true } } } }) : null
    const post = kind === "post" ? await db.post.findFirst({ where: { ...where, OR: [{ parentId: null }, { parent: { user: visible } }] }, select: { userId: true, body: true, user: { select: { username: true } } } }) : null
    const profile = kind.startsWith("profile-") ? await db.user.findFirst({ where: { id, ...visible }, select: { id: true, username: true, name: true, bio: true, avatar: true } }) : null
    const content = profileContent(kind, profile)
    const target = roll ?? saved ?? post ?? (profile && content ? { userId: profile.id, user: { username: profile.username } } : null)
    if (!target) return "missing"
    if (target.userId === userId) return "self"
    const targetTitle = roll?.title ?? saved?.movie?.title ?? saved?.tvSeries?.name ?? post?.body ?? content ?? "Saved title"
    const key = { reporterId: userId, targetKind: kind, targetId: id }
    const previous = await db.report.findUnique({ where: { reporterId_targetKind_targetId: key } })
    if (!previous) await db.report.create({ data: { ...key, reason, targetTitle, targetUsername: target.user.username } })
    // Removed material may be uploaded again, even if its contents are identical.
    else if (previous.status === "REMOVED" || (previous.status !== "OPEN" && previous.targetTitle !== targetTitle)) await db.report.update({ where: { id: previous.id }, data: { reason, targetTitle, targetUsername: target.user.username, status: "OPEN", createdAt: new Date(), resolvedAt: null } })
    return "done"
  })
}
export async function reportQueue(page = 1, filters: ReportFilters = reportFilters({})) {
  const { status, kind, order, q } = filters
  const where: Prisma.ReportWhereInput = {
    ...(status !== "ALL" ? { status } : {}),
    ...(kind !== "all" ? { targetKind: kind } : {}),
    ...(q ? { OR: [
      { id: { equals: q } }, { targetId: { equals: q } },
      { targetUsername: { contains: q.replace(/^@/, "") || q } }, { reporter: { username: { contains: q.replace(/^@/, "") || q } } },
      { reason: { contains: q } },
      // Avatar snapshots are binary image data encoded as text, not searchable content.
      { targetKind: { not: "profile-avatar" }, targetTitle: { contains: q } },
    ] } : {}),
  }
  const direction = order === "newest" ? "desc" : "asc"
  const [reports, total] = await Promise.all([
    prisma.report.findMany({ where, orderBy: [{ createdAt: direction }, { id: direction }], skip: (page - 1) * 50, take: 50, select: { id: true, targetKind: true, targetId: true, targetTitle: true, targetUsername: true, reason: true, status: true, createdAt: true, resolvedAt: true, reporter: { select: { username: true } } } }),
    prisma.report.count({ where }),
  ])
  // Show the original report alongside current content, including edited or deleted posts.
  const ids = (kind: string) => reports.filter(report => report.status === "OPEN" && report.targetKind === kind).map(report => report.targetId)
  const [posts, rolls, saves, profiles] = await Promise.all([
    prisma.post.findMany({ where: { id: { in: ids("post") } }, select: { id: true, body: true } }),
    prisma.roll.findMany({ where: { id: { in: ids("roll") } }, select: { id: true, title: true } }),
    prisma.watchlistItem.findMany({ where: { id: { in: ids("watchlist") } }, select: { id: true, movie: { select: { title: true } }, tvSeries: { select: { name: true } } } }),
    prisma.user.findMany({ where: { id: { in: reports.filter(report => report.status === "OPEN" && report.targetKind.startsWith("profile-")).map(report => report.targetId) } }, select: { id: true, username: true, name: true, bio: true, avatar: true } }),
  ])
  return { reports: reports.map(report => {
    if (report.status !== "OPEN") return { ...report, currentContent: null, evidenceVersion: evidenceVersion(null) }
    const currentContent = report.targetKind.startsWith("profile-") ? profileContent(report.targetKind, profiles.find(profile => profile.id === report.targetId)) : report.targetKind === "post" ? posts.find(post => post.id === report.targetId)?.body ?? null : report.targetKind === "roll" ? rolls.find(roll => roll.id === report.targetId)?.title ?? null : saves.find(save => save.id === report.targetId)?.movie?.title ?? saves.find(save => save.id === report.targetId)?.tvSeries?.name ?? null
    return { ...report, currentContent, evidenceVersion: evidenceVersion(currentContent) }
  }), total, hasNext: page * 50 < total }
}
export async function resolveReport(adminId: string, id: string, action: "dismiss" | "remove", note?: string, version?: string) {
  return prisma.$transaction(async (db) => {
    const admin = await db.user.findFirst({ where: { id: adminId, isAdmin: true, ...visible }, select: { id: true } })
    if (!admin) return false
    const report = await db.report.findUnique({ where: { id } })
    if (!report || report.status !== "OPEN") return false
    const target = { id: report.targetId }
    // Record exactly what is being moderated, rather than only the original report.
    const profile = report.targetKind.startsWith("profile-") ? await db.user.findUnique({ where: target, select: { id: true, username: true, name: true, bio: true, avatar: true } }) : null
    const ownerFields = { userId: true, user: { select: { username: true } } } as const
    const post = report.targetKind === "post" ? await db.post.findUnique({ where: target, select: { body: true, ...ownerFields } }) : null
    const roll = report.targetKind === "roll" ? await db.roll.findUnique({ where: target, select: { title: true, ...ownerFields } }) : null
    const saved = report.targetKind === "watchlist" ? await db.watchlistItem.findUnique({ where: target, select: { movie: { select: { title: true } }, tvSeries: { select: { name: true } }, ...ownerFields } }) : null
    const currentContent = profileContent(report.targetKind, profile) ?? post?.body ?? roll?.title ?? saved?.movie?.title ?? saved?.tvSeries?.name ?? null
    if (action === "remove" && (version ? version !== evidenceVersion(currentContent) : currentContent !== null && currentContent !== report.targetTitle)) return "changed" as const
    if (action === "remove") {
      // Usernames are permanent identifiers; the account tools handle abusive usernames.
      if (report.targetKind === "profile-username") return "unsupported" as const
      const owner = profile ? { userId: profile.id, user: { username: profile.username } } : post ?? roll ?? saved
      if (owner && currentContent !== null) await db.contentCase.create({ data: removalNotice({ accountId: owner.userId, username: owner.user.username, entityType: report.targetKind, entityId: report.targetId, content: currentContent }) })
      if (report.targetKind === "profile-name") await db.user.updateMany({ where: target, data: { name: null } })
      else if (report.targetKind === "profile-bio") await db.user.updateMany({ where: target, data: { bio: null } })
      else if (report.targetKind === "profile-avatar") await db.user.updateMany({ where: target, data: { avatar: null } })
      else if (report.targetKind === "roll") await db.roll.deleteMany({ where: target })
      else if (report.targetKind === "post") {
        // Removing a thread also removes its replies; resolve their reports together.
        const replies = await db.post.findMany({ where: { parentId: report.targetId }, select: { id: true, body: true, ...ownerFields } })
        for (let i = 0; i < replies.length; i += 100) {
          const batch = replies.slice(i, i + 100)
          await db.contentCase.createMany({ data: batch.map(reply => removalNotice({ accountId: reply.userId, username: reply.user.username, entityType: "post", entityId: reply.id, content: reply.body, threadId: report.targetId })) })
          await resolveRelatedReports(db, adminId, { targetKind: "post", targetId: { in: batch.map(reply => reply.id) } }, note || report.reason)
        }
        await db.post.deleteMany({ where: target })
      }
      else if (report.targetKind === "watchlist") await db.watchlistItem.deleteMany({ where: target })
      await resolveRelatedReports(db, adminId, { targetKind: report.targetKind, targetId: report.targetId }, note || report.reason, id)
      await db.report.update({ where: { id }, data: { status: "REMOVED", resolvedAt: new Date() } })
    } else await db.report.update({ where: { id }, data: { status: "DISMISSED", resolvedAt: new Date() } })
    await db.moderationLog.create({ data: { adminId, action: action === "remove" ? report.targetKind.startsWith("profile-") ? "CLEAR_PROFILE_FIELD" : "REMOVE_ACTIVITY" : "DISMISS_REPORT", entityType: report.targetKind, entityId: report.targetId, reason: note || report.reason, metadata: JSON.stringify({ reportId: id, title: report.targetKind === "profile-avatar" ? "Profile picture" : report.targetTitle, username: report.targetUsername, reportReason: report.reason, currentContent: report.targetKind === "profile-avatar" ? null : currentContent, reportedHash: evidenceVersion(report.targetTitle), currentHash: evidenceVersion(currentContent) }) } })
    return true
  })
}
