import type { Prisma } from "@/generated/prisma/client"
import { supersedeAppeals } from "./appeals"

export async function removeMember(db: Prisma.TransactionClient, id: string) {
  await supersedeAppeals(db, id, "The account was deleted.")
  await db.contentCase.updateMany({ where: { accountId: id, status: { in: ["NOTICE", "OPEN"] } }, data: { status: "SUPERSEDED", decision: "The account was deleted.", resolvedAt: new Date() } })
  // Match immutable IDs, not usernames: a new account may reuse an old username.
  // Resolve reports before cascading deletes remove the target rows and replies.
  const resolved = await db.$executeRaw`
    UPDATE reports SET status = 'REMOVED', resolvedAt = ${Date.now()}
    WHERE status = 'OPEN' AND (
      (targetKind IN ('profile-name', 'profile-bio', 'profile-avatar', 'profile-username') AND targetId = ${id})
      OR (targetKind = 'post' AND targetId IN (
        SELECT p.id FROM posts p LEFT JOIN posts parent ON parent.id = p.parentId
        WHERE p.userId = ${id} OR parent.userId = ${id}
      ))
      OR (targetKind = 'roll' AND targetId IN (SELECT id FROM rolls WHERE userId = ${id}))
      OR (targetKind = 'watchlist' AND targetId IN (SELECT id FROM watchlist_items WHERE userId = ${id}))
    )`
  // Reporter associations and moderation log target associations become null;
  // the existing evidence snapshots and administrator actions remain intact.
  await db.user.delete({ where: { id } })
  return resolved
}
