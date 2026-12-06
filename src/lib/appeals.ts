import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "./db"

export async function supersedeAppeals(db: Prisma.TransactionClient, accountId: string, reason: string) {
  await db.banAppeal.updateMany({ where: { accountId, status: "OPEN" }, data: { status: "SUPERSEDED", decision: reason, resolvedAt: new Date() } })
}

const memberFields = { status: true, statement: true, decision: true, createdAt: true, resolvedAt: true } as const

export async function memberAppeal(account: { id: string; password: string; sessionVersion: number }, statement?: string) {
  return prisma.$transaction(async db => {
    // Bind the request to the credential and ban state that was just verified.
    const user = await db.user.findFirst({ where: account, select: { id: true, username: true, isAdmin: true, isBanned: true, isActive: true, bannedReason: true, sessionVersion: true } })
    if (!user || user.isAdmin) return null
    const key = { accountId: user.id, banVersion: user.sessionVersion }
    if (!user.isBanned) {
      const appeal = await db.banAppeal.findFirst({ where: { accountId: user.id }, orderBy: { createdAt: "desc" }, select: memberFields })
      return { banned: false, banReason: null, appeal }
    }
    let appeal = await db.banAppeal.findUnique({ where: { accountId_banVersion: key }, select: memberFields })
    if (!appeal && statement) {
      appeal = await db.banAppeal.upsert({ where: { accountId_banVersion: key }, update: {}, create: { ...key, username: user.username, banReason: user.bannedReason, statement }, select: memberFields })
    }
    return { banned: true, banReason: user.bannedReason, appeal }
  })
}

export async function listAppeals(page: number, resolved: boolean) {
  const where: Prisma.BanAppealWhereInput = { status: resolved ? { not: "OPEN" } : "OPEN" }
  const [rows, openCount] = await Promise.all([
    prisma.banAppeal.findMany({ where, skip: (page - 1) * 25, take: 26, orderBy: [{ createdAt: resolved ? "desc" : "asc" }, { id: "asc" }] }),
    prisma.banAppeal.count({ where: { status: "OPEN" } }),
  ])
  return { items: rows.slice(0, 25), hasNext: rows.length > 25, openCount }
}

export async function decideAppeal(adminId: string, id: string, accept: boolean, decision: string) {
  return prisma.$transaction(async db => {
    const admin = await db.user.findFirst({ where: { id: adminId, isAdmin: true, isActive: true, isBanned: false }, select: { id: true } })
    if (!admin) return "forbidden"
    const appeal = await db.banAppeal.findUnique({ where: { id } })
    if (!appeal) return "missing"
    if (appeal.status !== "OPEN") return "changed"
    const target = await db.user.findFirst({ where: { id: appeal.accountId, isAdmin: false, isBanned: true, sessionVersion: appeal.banVersion }, select: { id: true } })
    if (!target) {
      await db.banAppeal.update({ where: { id }, data: { status: "SUPERSEDED", decision: "The original ban is no longer current.", resolvedAt: new Date() } })
      return "changed"
    }
    // Resolve only the precise ban that the member appealed. A stale appeal
    // must never lift a later ban or restore a revoked session.
    if (accept) await db.user.update({ where: { id: target.id }, data: { isBanned: false, isActive: true, bannedReason: null, sessionVersion: { increment: 1 } } })
    await db.banAppeal.update({ where: { id }, data: { status: accept ? "ACCEPTED" : "REJECTED", decision, resolvedAt: new Date() } })
    await db.moderationLog.create({ data: { adminId, userId: target.id, action: accept ? "ACCEPT_BAN_APPEAL" : "REJECT_BAN_APPEAL", entityType: "ban-appeal", entityId: id, reason: decision, metadata: JSON.stringify({ username: appeal.username, title: appeal.statement, reportReason: appeal.banReason, accountId: target.id, banVersion: appeal.banVersion }) } })
    return "done"
  })
}
