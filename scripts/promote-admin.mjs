import { DatabaseSync } from "node:sqlite"

const username = process.argv[2]?.trim()
if (!username) {
  console.error("Usage: npm run db:admin -- USERNAME")
  process.exit(1)
}
const url = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
if (!url.startsWith("file:")) throw new Error("DATABASE_URL must reference a local SQLite file.")

const db = new DatabaseSync(url.slice(5))
try {
  const result = db.prepare("UPDATE users SET isAdmin = 1, updatedAt = ? WHERE username = ? AND isActive = 1 AND isBanned = 0").run(Date.now(), username)
  if (result.changes === 1) console.log("Administrator access granted.")
  else {
    console.error("Active user not found.")
    process.exitCode = 1
  }
} finally {
  db.close()
}
