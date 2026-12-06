import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import bcrypt from "bcryptjs"
import { DatabaseSync } from "node:sqlite"
import { dirname, resolve } from "node:path"
import { mkdirSync } from "node:fs"

const parameters = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 }
const dummySalt = randomBytes(16)
let pending = 0

export class BusyError extends Error {}

async function derive(password: string, salt: Buffer) {
  if (pending >= 2) throw new BusyError("Authentication is busy. Please try again.")
  pending += 1
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, parameters, (error, key) => {
        if (error) reject(error)
        else resolve(key)
      })
    })
  } finally {
    pending -= 1
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const key = await derive(password, salt)
  return ["scrypt-v1", salt.toString("base64url"), key.toString("base64url")].join("$")
}

export async function checkPassword(password: string, stored?: string) {
  // Legacy bcrypt silently truncates after 72 bytes. Never accept a longer password as a match.
  if (stored?.startsWith("$2")) return Buffer.byteLength(password) <= 72 && bcrypt.compare(password, stored)

  const [scheme, salt, digest] = stored?.split("$") ?? []
  const expected = digest ? Buffer.from(digest, "base64url") : Buffer.alloc(0)
  const validFormat = scheme === "scrypt-v1" && !!salt && expected.length === 64
  const key = await derive(password, validFormat ? Buffer.from(salt, "base64url") : dummySalt)
  return validFormat && timingSafeEqual(key, expected)
}

let rateDatabase: DatabaseSync | undefined
let lastSweep = 0

export function takeAttempt(key: string, maximum: number, windowMs: number) {
  const now = Date.now()
  const id = createHash("sha256").update(key).digest("base64url")
  try {
    if (!rateDatabase) {
      const url = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
      const file = resolve(/*turbopackIgnore: true*/ url.slice(5) + ".limits.db")
      mkdirSync(dirname(file), { recursive: true })
      rateDatabase = new DatabaseSync(file)
      rateDatabase.exec("PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS limits_expiry ON limits(expires)")
    }
    if (now - lastSweep > 60_000) {
      rateDatabase.prepare("DELETE FROM limits WHERE expires <= ?").run(now)
      lastSweep = now
    }
    // One atomic statement enforces the same quota across processes and restarts.
    const result = rateDatabase.prepare(`INSERT INTO limits(id,count,expires)
      SELECT ?,1,? WHERE EXISTS(SELECT 1 FROM limits WHERE id=?) OR (SELECT COUNT(*) FROM limits) < 10000
      ON CONFLICT(id) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,
      expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
      WHERE expires<=? OR count<?`).run(id, now + windowMs, id, now, now, now, maximum)
    return Number(result.changes) === 1
  } catch {
    // Do not silently lose throttles when the disk is unavailable.
    return false
  }
}
