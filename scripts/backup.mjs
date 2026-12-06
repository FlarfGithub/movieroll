import "dotenv/config"
import { DatabaseSync, backup } from "node:sqlite"
import { createHash } from "node:crypto"
import { copyFileSync, createReadStream, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const databaseNames = new Set(["accounts.db", "limits.db", "artwork.db", "metadata-cache.db"])
const catalogNames = ["movies.json", "tv.json", "live.json", "MOVIELENS-README.txt"]
const allowedNames = new Set([...databaseNames, ...catalogNames])

async function fingerprint(file) {
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Expected a regular backup file: " + file)
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return { bytes: stat.size, sha256: hash.digest("hex") }
}

function checkContents(file, name) {
  if (databaseNames.has(name)) {
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      if (db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok") throw new Error("SQLite integrity check failed for " + name)
      if (name === "accounts.db" && db.prepare("PRAGMA foreign_key_check").get()) throw new Error("Broken account database reference")
    } finally { db.close() }
  } else if (name.endsWith(".json")) {
    const data = JSON.parse(readFileSync(file, "utf8"))
    const valid = name === "live.json" ? data?.titles && data?.sources && data?.revisions : Array.isArray(data)
    if (!valid) throw new Error("Invalid catalog structure in " + name)
  }
}

async function verify(target) {
  const manifest = JSON.parse(readFileSync(join(target, "manifest.json"), "utf8"))
  if (manifest.version !== 2 || !Array.isArray(manifest.files) || !Array.isArray(manifest.missing)) throw new Error("Expected a version 2 backup manifest. Older backups lack file checksums.")
  const seen = new Set()
  for (const entry of manifest.files) {
    if (!allowedNames.has(entry?.name) || seen.has(entry.name)) throw new Error("Unknown or duplicate backup file")
    seen.add(entry.name)
    const file = join(target, entry.name)
    const actual = await fingerprint(file)
    if (actual.bytes !== entry.bytes || actual.sha256 !== entry.sha256) throw new Error("Checksum mismatch: " + entry.name)
    checkContents(file, entry.name)
  }
  if (!seen.has("accounts.db")) throw new Error("Backup has no account database")
  const absent = new Set(manifest.missing)
  if (absent.size !== manifest.missing.length || [...absent].some(name => !allowedNames.has(name) || seen.has(name)) || seen.size + absent.size !== allowedNames.size) throw new Error("Incomplete backup inventory")
  console.log(`Verified ${seen.size} backup files in ${target}`)
  if (absent.size) console.log("Not present at backup time: " + [...absent].join(", "))
}

if (process.argv[2] === "--verify") {
  if (!process.argv[3]) throw new Error("Usage: npm run db:backup:verify -- <backup-directory>")
  await verify(resolve(process.argv[3]))
  process.exit(0)
}

const url = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
if (!url.startsWith("file:")) throw new Error("Expected a local SQLite database.")
const accountFile = resolve(url.slice(5))
if (!existsSync(accountFile)) throw new Error("Account database is missing.")
const liveFile = resolve(process.env.CATALOG_SYNC_FILE ?? "db/discovery/live.json")
const parent = resolve(process.argv[2] ?? "db/backups")
const target = join(parent, "movieroll-" + new Date().toISOString().replaceAll(":", "-") + "-" + process.pid)
mkdirSync(parent, { recursive: true, mode: 0o700 })
mkdirSync(target, { mode: 0o700 })

const files = []
const missing = []
async function record(name) {
  const file = join(target, name)
  checkContents(file, name)
  files.push({ name, ...await fingerprint(file) })
}
// SQLite's backup API includes committed WAL data even while the server is running.
for (const [source, name] of [
  [accountFile, "accounts.db"],
  [accountFile + ".limits.db", "limits.db"],
  [process.env.CATALOG_SYNC_FILE ? liveFile + ".artwork.db" : resolve("db/discovery/artwork.db"), "artwork.db"],
  [process.env.CATALOG_SYNC_FILE ? liveFile + ".metadata.db" : resolve("db/discovery/metadata-cache.db"), "metadata-cache.db"],
]) {
  if (!existsSync(source)) {
    if (name === "accounts.db") throw new Error("Account database disappeared during backup")
    missing.push(name)
    continue
  }
  const db = new DatabaseSync(source, { readOnly: true })
  const destination = join(target, name)
  try { await backup(db, destination) } finally { db.close() }
  await record(name)
}
// The base indexes preserve the local title IDs used by saved rolls and watchlists.
for (const name of catalogNames) {
  const source = name === "live.json" ? liveFile : resolve("db/discovery", name)
  if (!existsSync(source)) { missing.push(name); continue }
  copyFileSync(source, join(target, name))
  await record(name)
}
// Write the manifest last. Its presence marks a successfully completed backup.
writeFileSync(join(target, "manifest.json"), JSON.stringify({ version: 2, createdAt: new Date().toISOString(), files, missing }, null, 2), { mode: 0o600 })
console.log("Verified backup created: " + target)
if (missing.length) console.log("Not present at backup time: " + missing.join(", "))
