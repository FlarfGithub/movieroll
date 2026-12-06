import { prisma } from "./db"
import { removeMember } from "./account-deletion"
import { supersedeAppeals } from "./appeals"
import { evidenceVersion, resolveRelatedReports } from "./report-decisions"
import { removalNotice } from "./content-cases"

const userInfo = {
  id: true, username: true, name: true, email: true, isAdmin: true, isActive: true,
  isBanned: true, bannedReason: true, createdAt: true,
  _count: { select: { rolls: true, watchlist: true, likes: true } },
} as const

export async function listUsers(page: number, query: string) {
  const where = query ? { OR: [
    { username: { contains: query } }, { name: { contains: query } }, { email: { contains: query } },
  ] } : undefined
  const rows = await prisma.user.findMany({
    where, select: userInfo, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 25, take: 26,
  })
  return { users: rows.slice(0, 25), hasNext: rows.length > 25 }
}

export async function moderateUser(adminId: string, id: string, action: "ban" | "unban" | "delete", reason?: string) {
  return prisma.$transaction(async (db) => {
    // Keep the account change and its audit entry in the same transaction.
    const admin = await db.user.findFirst({ where: { id: adminId, isAdmin: true, isActive: true, isBanned: false }, select: { id: true } })
    if (!admin) return "protected"
    const user = await db.user.findUnique({ where: { id }, select: { isAdmin: true, isBanned: true, username: true, _count: { select: { adminLogs: true } } } })
    if (!user || user.isAdmin) return user ? "protected" : "missing"
    const ban = action === "ban"
    let resolvedReports = 0
    if (action === "delete") {
      if (user._count.adminLogs) return "protected"
      resolvedReports = await removeMember(db, id)
    } else if (ban !== user.isBanned) {
      await supersedeAppeals(db, id, "The account's moderation status was changed by an administrator.")
      await db.user.update({
        where: { id },
        data: {
          isBanned: ban, isActive: !ban, bannedReason: ban ? reason : null,
          ...(ban ? { sessionVersion: { increment: 1 } } : {}),
        },
      })
    } else {
      return "done"
    }
    await db.moderationLog.create({
      data: { adminId, userId: action === "delete" ? null : id, action: action.toUpperCase() + "_USER", entityType: "user", entityId: id, reason, metadata: JSON.stringify({ username: user.username, ...(action === "delete" ? { resolvedReports } : {}) }) },
    })
    return "done"
  })
}

export async function clearProfileField(adminId: string, id: string, field: "name" | "bio" | "avatar", reason: string) {
  return prisma.$transaction(async db => {
    const admin = await db.user.findFirst({ where: { id: adminId, isAdmin: true, isActive: true, isBanned: false }, select: { id: true } })
    if (!admin) return "protected"
    const user = await db.user.findUnique({ where: { id }, select: { username: true, name: true, bio: true, avatar: true } })
    if (!user) return "missing"
    const kind = "profile-" + field
    if (user[field] !== null) await db.contentCase.create({ data: removalNotice({ accountId: id, username: user.username, entityType: kind, entityId: id, content: user[field] }) })
    await db.user.update({ where: { id }, data: { [field]: null } })
    await resolveRelatedReports(db, adminId, { targetKind: kind, targetId: id }, reason)
    await db.moderationLog.create({ data: { adminId, userId: id, action: "CLEAR_PROFILE_FIELD", entityType: kind, entityId: id, reason, metadata: JSON.stringify({ username: user.username, title: field === "avatar" ? "Profile picture" : user[field], currentHash: evidenceVersion(user[field]) }) } })
    return "done"
  })
}

export async function moderationHistory(page = 1, limit = 25, query = "") {
  const rows = await prisma.moderationLog.findMany({
    where: query ? { OR: [{ action: { contains: query } }, { reason: { contains: query } }, { entityType: { contains: query } }, { entityId: { contains: query } }, { metadata: { contains: query } }, { admin: { username: { contains: query } } }] } : undefined,
    skip: (page - 1) * 25, take: limit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true, action: true, reason: true, entityId: true, entityType: true, metadata: true, createdAt: true,
      admin: { select: { username: true } }, user: { select: { username: true } },
    },
  })
  return rows.map(({ metadata, ...row }) => {
    let details: { username?: string; title?: string; reportReason?: string; currentContent?: string | null; reportId?: string; reportedHash?: string; currentHash?: string; reportedAt?: string } = {}
    try { if (metadata) details = JSON.parse(metadata) ?? {} } catch { /* Older audit entries may not contain structured details. */ }
    return { ...row, targetUsername: details.username ?? row.user?.username ?? null, targetTitle: details.title ?? null, reportReason: details.reportReason ?? null, currentContent: details.currentContent ?? null, reportId: details.reportId ?? null, reportedHash: details.reportedHash ?? null, currentHash: details.currentHash ?? null, reportedAt: details.reportedAt ?? null }
  })
}
