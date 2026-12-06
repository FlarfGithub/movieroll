import { createHash } from "node:crypto"
import type { Prisma } from "@/generated/prisma/client"

export const evidenceVersion = (content: string | null) => createHash("sha256").update(JSON.stringify(content)).digest("hex")

// Archive each related report before it can be reopened and its evidence replaced.
// Keep avatar fingerprints in the audit history without duplicating image payloads.
export async function resolveRelatedReports(db: Prisma.TransactionClient, adminId: string, where: Prisma.ReportWhereInput, reason: string, excludedId?: string) {
  const filter: Prisma.ReportWhereInput = { AND: [where, { status: "OPEN" }, ...(excludedId ? [{ id: { not: excludedId } }] : [])] }
  const resolvedAt = new Date()
  for (;;) {
    const reports = await db.report.findMany({ where: filter, take: 50, orderBy: { id: "asc" }, select: { id: true, targetId: true, targetKind: true, targetUsername: true, targetTitle: true, reason: true, createdAt: true } })
    if (!reports.length) break
    await db.moderationLog.createMany({ data: reports.map(report => ({
      adminId, action: "RESOLVE_RELATED_REPORT", entityType: report.targetKind, entityId: report.targetId, reason,
      metadata: JSON.stringify({ reportId: report.id, username: report.targetUsername, title: report.targetKind === "profile-avatar" ? "Profile picture" : report.targetTitle, reportReason: report.reason, reportedHash: evidenceVersion(report.targetTitle), reportedAt: report.createdAt, status: "REMOVED" }),
    })) })
    await db.report.updateMany({ where: { id: { in: reports.map(report => report.id) }, status: "OPEN" }, data: { status: "REMOVED", resolvedAt } })
  }
}
