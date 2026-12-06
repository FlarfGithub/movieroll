import "dotenv/config"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"

const url = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
if (!url.startsWith("file:")) throw new Error("DATABASE_URL must reference a local SQLite file.")
const file = resolve(url.slice(5))

// Initialize a missing SQLite file before handing it to Prisma's Windows schema engine.
if (!existsSync(file)) {
  mkdirSync(dirname(file), { recursive: true })
  const database = new DatabaseSync(file)
  try {
    database.exec("PRAGMA user_version = 0")
  } finally {
    database.close()
  }
}

const prisma = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url))
const result = spawnSync(process.execPath, [prisma, "db", "push"], { stdio: "inherit" })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
