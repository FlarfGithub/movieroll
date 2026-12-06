import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const root = new URL("../", import.meta.url)
try {
  writeFileSync(new URL(".env", root),
    readFileSync(new URL(".env.example", root), "utf8").replace('NEXTAUTH_SECRET=""', 'NEXTAUTH_SECRET="' + randomBytes(32).toString("base64") + '"'),
    { flag: "wx" },
  )
  console.log("Created .env with a new session secret.")
} catch (error) {
  if (error.code !== "EEXIST") throw error
}

const cli = fileURLToPath(new URL("node_modules/prisma/build/index.js", root))
const sync = fileURLToPath(new URL("scripts/sync-db.mjs", root))
for (const args of [[cli, "generate"], [sync]]) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
