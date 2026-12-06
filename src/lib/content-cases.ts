import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "./db"
import { evidenceVersion } from "./report-decisions"

type Removal = { accountId: string; username: string; entityType: string; entityId: string; content: string; threadId?: string }

export function removalNotice(removal: Removal): Prisma.ContentCaseCreateManyInput {
  const { content, ...target } = removal
  return {
    ...target,
    content: removal.entityType === "profile-avatar" ? "Profile picture" : content,
    evidenceHash: evidenceVersion(content),
    // Do not expose the reporter, their report reason or private moderator notes.
    reason: removal.threadId ? "Reply removed with its parent thread." : removal.entityType.startsWith("profile-") ? "Profile field cleared by moderation." : "Activity removed after moderation review.",
  }
}

const memberFields = { id: true, entityType: true, content: true, reason: true, status: true, statement: true, decision: true, createdAt: true, submittedAt: true, resolvedAt: true } as const

export async function listMemberCases(accountId: string, page: number) {
  const rows = await prisma.contentCase.findMany({ where: { accountId }, select: memberFields, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 25, take: 26 })
  return { items: rows.slice(0, 25), hasNext: rows.length > 25 }
}

export async function submitContentAppeal(accountId: string, id: string, statement: string) {
  return prisma.$transaction(async db => {
    if (!await db.user.findFirst({ where: { id: accountId, isActive: true, isBanned: false }, select: { id: true } })) return "forbidden"
    const item = await db.contentCase.findFirst({ where: { id, accountId }, select: { status: true } })
    if (!item) return "missing"
    if (item.status !== "NOTICE") return "changed"
    const changed = await db.contentCase.updateMany({ where: { id, accountId, status: "NOTICE" }, data: { status: "OPEN", statement, submittedAt: new Date() } })
    return changed.count === 1 ? "done" : "changed"
  })
}

export async function listContentAppeals(page: number, resolved: boolean) {
  const where: Prisma.ContentCaseWhereInput = resolved ? { status: { in: ["ACCEPTED", "REJECTED", "SUPERSEDED"] }, statement: { not: null } } : { status: "OPEN" }
  const [rows, openCount] = await Promise.all([
    prisma.contentCase.findMany({ where, orderBy: [{ submittedAt: resolved ? "desc" : "asc" }, { id: "asc" }], skip: (page - 1) * 25, take: 26 }),
    prisma.contentCase.count({ where: { status: "OPEN" } }),
  ])
  return { items: rows.slice(0, 25), hasNext: rows.length > 25, openCount }
}

export async function decideContentAppeal(adminId: string, id: string, accept: boolean, decision: string) {
  return prisma.$transaction(async db => {
    if (!await db.user.findFirst({ where: { id: adminId, isAdmin: true, isActive: true, isBanned: false }, select: { id: true } })) return "forbidden"
    const item = await db.contentCase.findUnique({ where: { id } })
    if (!item) return "missing"
    if (item.status !== "OPEN") return "changed"
    const owner = await db.user.findUnique({ where: { id: item.accountId }, select: { id: true } })
    if (!owner) return "changed"
    // Accepted reviews correct the moderation record. Deleted rows, likes and
    // replies cannot safely be recreated; current profile content stays intact.
    const changed = await db.contentCase.updateMany({ where: { id, status: "OPEN" }, data: { status: accept ? "ACCEPTED" : "REJECTED", decision, resolvedAt: new Date() } })
    if (changed.count !== 1) return "changed"
    await db.moderationLog.create({ data: {
      adminId, userId: owner.id, action: accept ? "ACCEPT_CONTENT_APPEAL" : "REJECT_CONTENT_APPEAL", entityType: item.entityType, entityId: item.entityId, reason: decision,
      metadata: JSON.stringify({ caseId: id, username: item.username, title: item.content, reportReason: item.statement, reportedHash: item.evidenceHash }),
    } })
    return "done"
  })
}
