import "dotenv/config"
import { DatabaseSync } from "node:sqlite"
import { existsSync } from "node:fs"
import { resolve } from "node:path"

const days = Number(process.argv[2] ?? 365)
if (process.argv.length > 3 || !Number.isSafeInteger(days) || days < 1 || days > 36500) {
  throw new Error("Usage: npm run db:audit-retention -- <days from 1 to 36500>")
}
const url = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
if (!url.startsWith("file:")) throw new Error("Expected a local SQLite database.")
const file = resolve(url.slice(5))
if (!existsSync(file)) throw new Error("Account database is missing.")
const cutoff = Date.now() - days * 86400000
const db = new DatabaseSync(file, { readOnly: true })

// Review the amount of old evidence without reading or exporting individual
// reports, pictures, statements, or identities. Dates support both SQLite
// integer timestamps and older Prisma ISO timestamp storage.
const older = column => `(CASE WHEN typeof(${column}) IN ('integer','real') THEN ${column} ELSE unixepoch(${column}) * 1000 END) < ?`
try {
  const reports = db.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(length(CAST(targetTitle AS BLOB))),0) AS evidenceBytes FROM reports WHERE status IN ('REMOVED','DISMISSED') AND ${older('resolvedAt')}`).get(cutoff)
  const logs = db.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(length(CAST(metadata AS BLOB))),0) AS metadataBytes FROM moderation_logs WHERE ${older('createdAt')}`).get(cutoff)
  const appeals = db.prepare(`SELECT COUNT(*) AS count FROM ban_appeals a WHERE a.status <> 'OPEN' AND ${older('a.resolvedAt')} AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a.accountId AND u.isBanned = 1 AND u.sessionVersion = a.banVersion)`).get(cutoff)
  const openReports = db.prepare("SELECT COUNT(*) AS count FROM reports WHERE status = 'OPEN'").get().count
  const openAppeals = db.prepare("SELECT COUNT(*) AS count FROM ban_appeals WHERE status = 'OPEN'").get().count
  const pendingContentCases = db.prepare("SELECT status, COUNT(*) AS count FROM content_cases WHERE status IN ('NOTICE','OPEN') GROUP BY status").all()
  const historicalContentCases = db.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(length(CAST(content AS BLOB))),0) AS evidenceBytes FROM content_cases WHERE status IN ('ACCEPTED','REJECTED','SUPERSEDED') AND ${older('resolvedAt')}`).get(cutoff)
  console.log(JSON.stringify({ readOnly: true, reviewAgeDays: days, cutoff: new Date(cutoff).toISOString(), resolvedReports: reports, oldAuditEntries: logs, historicalAppeals: appeals.count, openReports, openAppeals, pendingContentCases, historicalContentCases }, null, 2))
} finally {
  db.close()
}
