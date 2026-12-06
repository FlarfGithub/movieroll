import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { spawn, spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createServer } from "node:net"
import { DatabaseSync } from "node:sqlite"
import { setTimeout as delay } from "node:timers/promises"
import sharp from "sharp"

const movies = JSON.parse(readFileSync("db/discovery/movies.json", "utf8"))
const tv = JSON.parse(readFileSync("db/discovery/tv.json", "utf8"))
const [good, missing, stale, retired] = movies.slice(0, 4)
const series = tv[0]

if (process.argv.includes("--repair")) {
  const { queueMetadata } = await import("../src/lib/metadata-store.ts")
  queueMetadata("movie", [], "updated")
  const db = new DatabaseSync(process.env.CATALOG_SYNC_FILE + ".artwork.db")
  try {
    assert.equal(db.prepare("SELECT due FROM metadata_jobs WHERE type='movie' AND id=?").get(missing.tmdbId).due, 0, "Missing artwork is requeued on restart")
  } finally { db.close() }
} else if (process.argv.includes("--seed")) {
  // Run in a separate process so the SQLite connection is closed before cleanup.
  const { queueMetadata, claimMetadata, finishMetadata, saveArtwork, titleIsReady, readyTitleIdentities } = await import("../src/lib/metadata-store.ts")
  queueMetadata("movie", [good, missing, stale, retired], "initial")
  queueMetadata("tv", [series], "initial")
  const bytes = await sharp({ create: { width: 40, height: 60, channels: 3, background: "#456d50" } }).webp().toBuffer()
  const posterPath = saveArtwork(bytes)
  const metadata = { overview: "Fixture synopsis.", posterPath, source: null, sourceUrl: null }
  for (const job of claimMetadata("movie", 4)) finishMetadata(job, job.title.tmdbId === good.tmdbId ? metadata : { ...metadata, posterPath: null }, false)
  for (const job of claimMetadata("tv", 1)) finishMetadata(job, metadata, false)
  const db = new DatabaseSync(process.env.CATALOG_SYNC_FILE + ".artwork.db")
  try {
    const before = db.prepare("SELECT due,failures FROM metadata_jobs WHERE type='movie' AND id=?").get(missing.tmdbId)
    queueMetadata("movie", [good, { ...missing, voteCount: (missing.voteCount ?? 0) + 1 }, stale], "updated")
    assert.deepEqual(db.prepare("SELECT due,failures FROM metadata_jobs WHERE type='movie' AND id=?").get(missing.tmdbId), before, "Popularity changes preserve retries")
    assert.equal(db.prepare("SELECT id FROM metadata_jobs WHERE type='movie' AND id=?").get(retired.tmdbId), undefined, "Retired jobs are removed")
    assert.ok(db.prepare("SELECT id FROM title_metadata WHERE type='movie' AND id=?").get(retired.tmdbId), "Historical metadata is retained")
    const write = db.prepare("UPDATE title_metadata SET identity=?,payload=?,completed=1,hasArtwork=1 WHERE type='movie' AND id=?")
    const readyBefore = readyTitleIdentities("movie")
    assert.equal(readyTitleIdentities("movie"), readyBefore, "Repeated reads reuse the readiness index")
    write.run(JSON.stringify([missing.title, missing.year]), JSON.stringify({ ...metadata, posterPath: "/api/artwork/" + "0".repeat(64) }), missing.tmdbId)
    write.run(JSON.stringify([stale.title, (stale.year ?? 2000) - 1]), JSON.stringify(metadata), stale.tmdbId)
    db.prepare("UPDATE metadata_jobs SET failures=0,due=? WHERE type='movie' AND id=?").run(Date.now() + 86400000, missing.tmdbId)
    assert.ok(titleIsReady(good) && titleIsReady(series) && !titleIsReady(missing) && !titleIsReady(stale))
    assert.notEqual(readyTitleIdentities("movie"), readyBefore, "A second SQLite connection invalidates the readiness index")
    const refreshed = readyTitleIdentities("movie")
    assert.equal(refreshed.get(good.tmdbId), JSON.stringify([good.title, good.year]))
    assert.equal(refreshed.has(missing.tmdbId), false)
    assert.notEqual(refreshed.get(stale.tmdbId), JSON.stringify([stale.title, stale.year]))
  } finally { db.close() }
} else {
  const directory = mkdtempSync(join(tmpdir(), "movieroll-metadata-"))
  const database = join(directory, "accounts.db")
  const probe = createServer()
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve))
  const port = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  const origin = "http://localhost:" + port
  const env = { ...process.env, DATABASE_URL: "file:" + database, NEXTAUTH_URL: origin, NEXTAUTH_SECRET: randomBytes(32).toString("base64"), CATALOG_SYNC_DISABLED: "1", METADATA_SYNC_DISABLED: "1", CATALOG_SYNC_FILE: join(directory, "catalog.json"), RESEND_API_KEY: "", MAIL_FROM: "", EMAIL_VERIFICATION_REQUIRED: "0", NODE_ENV: "production" }
  let server, logs = "", checks = 0
  const cookies = new Map()
  async function request(path, data, status = 200) {
    const headers = { origin, cookie: [...cookies].map(([key, value]) => key + "=" + value).join("; ") }
    if (data !== undefined) headers["content-type"] = data instanceof URLSearchParams ? "application/x-www-form-urlencoded" : "application/json"
    const response = await fetch(origin + path, { method: data === undefined ? "GET" : "POST", headers, body: data instanceof URLSearchParams ? data : JSON.stringify(data), redirect: "manual", signal: AbortSignal.timeout(20000) })
    for (const header of response.headers.getSetCookie()) {
      const first = header.split(";")[0], index = first.indexOf("=")
      cookies.set(first.slice(0, index), first.slice(index + 1))
    }
    assert.equal(response.status, status, path)
    checks++
    return response.headers.get("content-type")?.includes("application/json") ? response.json() : response.arrayBuffer()
  }
  try {
    for (const args of [["scripts/sync-db.mjs"], ["scripts/qa-metadata.mjs", "--seed"], ["scripts/qa-metadata.mjs", "--repair"]]) {
      const result = spawnSync(process.execPath, args, { env, encoding: "utf8" })
      assert.equal(result.status, 0, result.stdout + result.stderr)
    }
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "localhost", "--port", String(port)], { env, stdio: ["ignore", "pipe", "pipe"] })
    for (const stream of [server.stdout, server.stderr]) stream.on("data", data => { logs = (logs + data).slice(-6000) })
    let ready = false
    for (let i = 0; i < 40; i++) {
      try { if ((await fetch(origin + "/api/health", { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break } } catch {}
      if (server.exitCode !== null) break
      await delay(500)
    }
    assert.ok(ready, "Production server started")
    const health = await request("/api/health")
    assert.equal(health.catalog.readyMovies, 1)
    assert.equal(health.catalog.readyTV, 1)
    const options = await request("/api/catalog?mode=options")
    assert.deepEqual(options.options.movie.years, [String(good.year)])
    for (const [type, expected] of [["movie", good], ["tv", series]]) {
      const { title, candidates } = await request("/api/rolls", { type, readyOnly: false })
      assert.equal(title.tmdbId, expected.tmdbId)
      assert.ok(title.overview && title.posterPath && candidates.length === 1)
      assert.ok((await request(title.posterPath)).byteLength > 0)
      const search = await request("/api/titles/search?" + new URLSearchParams({ type, q: expected.title }))
      assert.deepEqual(search.items.map(t => t.tmdbId), [expected.tmdbId])
      const featured = await request("/api/catalog?type=" + type)
      assert.deepEqual(featured.map(t => t.tmdbId), [expected.tmdbId])
      await request("/api/rolls", { type, exclude: expected.tmdbId }, 404)
      const filtered = await request("/api/rolls", { type, year: expected.year, minRating: 0 })
      assert.equal(filtered.title.tmdbId, expected.tmdbId)
    }
    assert.equal((await request("/api/movies/random")).tmdbId, good.tmdbId)
    for (const item of [missing, stale]) {
      const search = await request("/api/titles/search?type=movie&q=" + encodeURIComponent(item.title))
      assert.equal(search.total, 0)
    }
    const password = "FixturePassword-12345"
    await request("/api/auth/register", { username: "fixture_user", email: "fixture@example.test", password }, 201)
    const { csrfToken } = await request("/api/auth/csrf")
    await request("/api/auth/callback/credentials", new URLSearchParams({ csrfToken, email: "fixture@example.test", password, callbackUrl: origin + "/", json: "true" }))
    assert.equal((await request("/api/auth/session")).user.username, "fixture_user")
    await request("/api/watchlist", { type: "movie", tmdbId: missing.tmdbId }, 409)
    const saved = await request("/api/watchlist", { type: "movie", tmdbId: good.tmdbId })
    assert.ok(saved.id)
    assert.deepEqual(await request("/api/watchlist", { type: "movie", tmdbId: good.tmdbId }), saved)
    console.log(`PASS: metadata queue, identity, retry and ${checks} HTTP checks using an isolated database.`)
  } catch (error) {
    console.error(error, logs)
    process.exitCode = 1
  } finally {
    if (server && server.exitCode === null) {
      server.kill()
      await Promise.race([new Promise(resolve => server.once("exit", resolve)), delay(3000)])
    }
    try { rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }) } catch { console.warn("Temporary database remains at", directory) }
  }
}
