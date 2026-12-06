import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"

const root = mkdtempSync(join(tmpdir(), "movieroll-backup-qa-"))
const script = resolve("scripts/backup.mjs")
const source = join(root, "source.db")
const discovery = join(root, "db", "discovery")
const live = join(discovery, "live.json")
const backups = join(root, "backups")
const env = { ...process.env, DATABASE_URL: "file:" + source, CATALOG_SYNC_FILE: live }
const run = args => spawnSync(process.execPath, [script, ...args], { cwd: root, env, encoding: "utf8" })

mkdirSync(discovery, { recursive: true })
writeFileSync(join(discovery, "movies.json"), JSON.stringify([{ type: "movie", tmdbId: 123, title: "Fixture" }]))
writeFileSync(join(discovery, "tv.json"), "[]")
writeFileSync(join(discovery, "MOVIELENS-README.txt"), "Test fixture license")
writeFileSync(live, JSON.stringify({ titles: {}, sources: {}, revisions: {} }))
const db = new DatabaseSync(source)
try {
  db.exec("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE fixture (id INTEGER PRIMARY KEY, label TEXT); INSERT INTO fixture VALUES (1,'committed')")
  db.exec("BEGIN; INSERT INTO fixture VALUES (2,'uncommitted')")
  const created = run([backups])
  assert.equal(created.status, 0, created.stdout + created.stderr)
  const target = join(backups, readdirSync(backups)[0])
  const manifest = JSON.parse(readFileSync(join(target, "manifest.json"), "utf8"))
  assert.equal(manifest.version, 2)
  assert.deepEqual(manifest.files.map(entry => entry.name).sort(), ["MOVIELENS-README.txt", "accounts.db", "live.json", "movies.json", "tv.json"].sort())
  assert.deepEqual(manifest.missing.sort(), ["artwork.db", "limits.db", "metadata-cache.db"].sort())
  const verified = run(["--verify", target])
  assert.equal(verified.status, 0, verified.stdout + verified.stderr)
  const restored = join(root, "restored.db")
  copyFileSync(join(target, "accounts.db"), restored)
  const recovered = new DatabaseSync(restored, { readOnly: true })
  try {
    assert.deepEqual(recovered.prepare("SELECT label FROM fixture ORDER BY id").all().map(row => row.label), ["committed"])
  } finally { recovered.close() }
  // Corrupt an isolated copy and ensure the verifier rejects it.
  writeFileSync(join(target, "movies.json"), "[]")
  const corrupted = run(["--verify", target])
  assert.notEqual(corrupted.status, 0)
  assert.match(corrupted.stderr, /Checksum mismatch: movies\.json/)
  console.log("Backup QA passed: base indexes, missing files, WAL recovery, verification and corruption detection.")
} finally {
  db.close()
  rmSync(root, { recursive: true, force: true })
}
