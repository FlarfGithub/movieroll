import { DatabaseSync } from "node:sqlite"
import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { createHash } from "node:crypto"
import type { MovieMetadata, Title, TitleType } from "./titles"

const hour = 3600000
let connection: DatabaseSync | undefined
let readyRevision = 0
const readyCache = new Map<TitleType, { version: string; identities: Map<number, string> }>()
function database() {
  if (!connection) {
    const file = resolve(/*turbopackIgnore: true*/ process.env.CATALOG_SYNC_FILE ? process.env.CATALOG_SYNC_FILE + ".artwork.db" : "db/discovery/artwork.db")
    mkdirSync(dirname(file), { recursive: true })
    connection = new DatabaseSync(file)
    connection.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS artwork (id TEXT PRIMARY KEY, bytes BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS title_metadata (
        type TEXT NOT NULL, id INTEGER NOT NULL, identity TEXT NOT NULL, payload TEXT NOT NULL,
        completed INTEGER NOT NULL, hasArtwork INTEGER NOT NULL, updated INTEGER NOT NULL,
        PRIMARY KEY(type,id)
      );
      CREATE TABLE IF NOT EXISTS metadata_jobs (
        type TEXT NOT NULL, id INTEGER NOT NULL, identity TEXT NOT NULL, input TEXT NOT NULL,
        priority INTEGER NOT NULL, due INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(type,id)
      );
      CREATE INDEX IF NOT EXISTS metadata_jobs_due ON metadata_jobs(type,due,priority);
      CREATE INDEX IF NOT EXISTS title_metadata_ready ON title_metadata(type,completed);
      CREATE TABLE IF NOT EXISTS metadata_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `)
  }
  return connection
}
const identity = (title: Pick<Title, "title" | "year">) => JSON.stringify([title.title, title.year])
export const localArtwork = (value: string | null | undefined) => typeof value === "string" && /^\/api\/artwork\/[a-f0-9]{64}$/.test(value) ? value : null

// A local-looking URL is not enough: a restored or incomplete library may lack its blob.
export function existingArtwork(value: string | null | undefined) {
  const path = localArtwork(value)
  return path && database().prepare("SELECT 1 FROM artwork WHERE id = ? AND length(bytes) > 0").get(path.slice("/api/artwork/".length)) ? path : null
}

export function readTitleMetadata(type: TitleType, id: number, title: Pick<Title, "title" | "year">): MovieMetadata | null {
  const row = database().prepare("SELECT payload, identity FROM title_metadata WHERE type = ? AND id = ?").get(type, id)
  if (typeof row?.payload !== "string" || row.identity !== identity(title)) return null
  const metadata = JSON.parse(row.payload) as MovieMetadata
  return { ...metadata, posterPath: existingArtwork(metadata.posterPath) }
}

export function storedMetadata(title: Title): MovieMetadata {
  const saved = readTitleMetadata(title.type, title.tmdbId, title)
  const tvmaze = title.type === "tv" && title.tmdbId >= 1_000_000_000
  return {
    ...saved, remoteArtwork: undefined, overview: saved?.overview ?? title.overview, posterPath: saved?.posterPath ?? existingArtwork(title.posterPath),
    source: saved?.source ?? (tvmaze && title.overview ? "TVmaze" : null),
    sourceUrl: saved?.sourceUrl ?? (tvmaze ? "https://www.tvmaze.com/shows/" + (title.tmdbId - 1_000_000_000) : null),
  }
}

export function hydrateTitle<T extends Title>(title: T): T {
  const metadata = storedMetadata(title)
  return { ...title, overview: metadata.overview, posterPath: metadata.posterPath, backdropPath: existingArtwork(title.backdropPath) }
}

export function saveArtwork(bytes: Buffer) {
  if (!bytes.length) throw new Error("Empty artwork")
  const id = createHash("sha256").update(bytes).digest("hex")
  const saved = database().prepare("INSERT INTO artwork VALUES (?,?) ON CONFLICT(id) DO UPDATE SET bytes=excluded.bytes WHERE length(artwork.bytes)=0").run(id, bytes)
  if (saved.changes) readyRevision++
  return "/api/artwork/" + id
}
export function readArtwork(id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) return null
  const row = database().prepare("SELECT bytes FROM artwork WHERE id = ?").get(id)
  return row?.bytes instanceof Uint8Array && row.bytes.length > 0 ? new Uint8Array(row.bytes) : null
}

// Index the existing catalog once; repeat only when the base or live snapshot changes.
const lastRepairCheck = new Map<TitleType, number>()
function recoverMissingArtwork(type: TitleType) {
  const now = Date.now()
  if (now - (lastRepairCheck.get(type) ?? 0) < hour) return
  // Restores can lose a blob even when its metadata record says it is complete.
  // Requeue those records early without resetting jobs already backing off.
  database().prepare(`UPDATE metadata_jobs SET due=0 WHERE type=? AND failures=0 AND due>?
    AND EXISTS (SELECT 1 FROM title_metadata m LEFT JOIN artwork a
      ON '/api/artwork/' || a.id = json_extract(m.payload, '$.posterPath')
      AND a.id=substr(json_extract(m.payload, '$.posterPath'),14) AND length(a.bytes)>0
      WHERE m.type=metadata_jobs.type AND m.id=metadata_jobs.id AND m.completed=1 AND m.identity=metadata_jobs.identity AND a.id IS NULL)`).run(type, now)
  lastRepairCheck.set(type, now)
}

export function queueMetadata(type: TitleType, titles: Title[], signature: string) {
  const db = database()
  const key = "catalog:v4:" + type
  if (db.prepare("SELECT value FROM metadata_settings WHERE key = ?").get(key)?.value === signature) {
    recoverMissingArtwork(type)
    return
  }
  const insert = db.prepare(`INSERT INTO metadata_jobs(type,id,identity,input,priority,due) VALUES(?,?,?,?,?,0)
    ON CONFLICT(type,id) DO UPDATE SET identity=excluded.identity,input=excluded.input,priority=excluded.priority,
      due=CASE WHEN metadata_jobs.input <> excluded.input THEN 0 ELSE metadata_jobs.due END,
      failures=CASE WHEN metadata_jobs.input <> excluded.input THEN 0 ELSE metadata_jobs.failures END
    WHERE metadata_jobs.input <> excluded.input OR metadata_jobs.priority <> excluded.priority`)
  db.exec("BEGIN IMMEDIATE")
  try {
    // Keep scheduling current titles only; historical metadata and artwork stay intact.
    db.exec("CREATE TEMP TABLE IF NOT EXISTS current_metadata_ids (id INTEGER PRIMARY KEY); DELETE FROM current_metadata_ids")
    const markCurrent = db.prepare("INSERT OR IGNORE INTO current_metadata_ids VALUES (?)")
    const current = new Date().getUTCFullYear()
    for (const title of titles) {
      // New releases and titles with many audience votes are handled early.
      const recent = title.year && title.year >= current - 1 ? 1000000 : 0
      const priority = recent + Math.min(title.voteCount ?? (title.rating ? 100 : 0), 999999)
      const input = JSON.stringify({ type: title.type, tmdbId: title.tmdbId, title: title.title, year: title.year, overview: title.overview, posterPath: title.posterPath, backdropPath: null, rating: null, genreIds: [] })
      insert.run(type, title.tmdbId, identity(title), input, priority)
      markCurrent.run(title.tmdbId)
    }
    db.prepare("DELETE FROM metadata_jobs WHERE type = ? AND id NOT IN (SELECT id FROM current_metadata_ids)").run(type)
    db.prepare("INSERT OR REPLACE INTO metadata_settings VALUES (?,?)").run(key, signature)
    db.exec("COMMIT")
  } catch (error) { db.exec("ROLLBACK"); throw error }
  recoverMissingArtwork(type)
}

export type MetadataJob = { title: Title; failures: number; input: string; lease: number }
export function claimMetadata(type: TitleType, limit: number, order: "newest" | "popular" | "oldest" = "newest"): MetadataJob[] {
  const db = database()
  db.exec("BEGIN IMMEDIATE")
  try {
    const now = Date.now()
    const rows = db.prepare("SELECT id,input,failures FROM metadata_jobs WHERE type = ? AND due <= ? ORDER BY " + (order === "oldest" ? "due ASC, id ASC" : order === "popular" ? "(priority % 1000000) DESC, due ASC, id ASC" : "priority DESC, due ASC, id ASC") + " LIMIT ?").all(type, now, limit)
    const lease = db.prepare("UPDATE metadata_jobs SET due = ? WHERE type = ? AND id = ?")
    for (const row of rows) lease.run(now + 5 * 60000, type, Number(row.id))
    db.exec("COMMIT")
    return rows.map(row => ({ title: JSON.parse(String(row.input)) as Title, failures: Number(row.failures), input: String(row.input), lease: now + 5 * 60000 }))
  } catch (error) { db.exec("ROLLBACK"); throw error }
}

export function finishMetadata(job: MetadataJob, metadata: MovieMetadata, failed: boolean) {
  const db = database()
  const { title } = job
  const previous = readTitleMetadata(title.type, title.tmdbId, title)
  const artwork = existingArtwork(metadata.posterPath)
  // Never replace a successful field with a temporary upstream failure.
  const result: MovieMetadata = {
    ...previous, ...metadata,
    overview: metadata.overview?.trim() ? metadata.overview : previous?.overview ?? null,
    posterPath: artwork ?? previous?.posterPath ?? null,
    source: metadata.overview?.trim() ? metadata.source : previous?.source ?? metadata.source,
    sourceUrl: metadata.overview?.trim() ? metadata.sourceUrl : previous?.sourceUrl ?? metadata.sourceUrl,
    artworkSource: artwork ? metadata.artworkSource : previous?.artworkSource,
    artworkSourceUrl: artwork ? metadata.artworkSourceUrl : previous?.artworkSourceUrl,
    remoteArtwork: artwork ? metadata.remoteArtwork : previous?.remoteArtwork ?? metadata.remoteArtwork,
    alternatePoster: null,
    alternateArtworkSource: undefined,
    alternateArtworkSourceUrl: undefined,
  }
  const complete = !!result.posterPath && !!result.overview?.trim()
  const failures = complete && !failed ? 0 : job.failures + 1
  const delay = complete && !failed ? 30 * 24 * hour : Math.min(7 * 24 * hour, (failed ? 0.25 : 4) * hour * 2 ** Math.min(failures - 1, 8))
  db.exec("BEGIN IMMEDIATE")
  try {
    // A changed catalog record may have been enqueued during this download.
    const current = db.prepare("SELECT identity,input,due FROM metadata_jobs WHERE type=? AND id=?").get(title.type, title.tmdbId)
    const changed = current?.identity === identity(title) && current.input === job.input && current.due === job.lease
    if (changed) {
      db.prepare("INSERT OR REPLACE INTO title_metadata VALUES(?,?,?,?,?,?,?)").run(title.type, title.tmdbId, identity(title), JSON.stringify(result), Number(complete), Number(!!result.posterPath), Date.now())
      db.prepare("UPDATE metadata_jobs SET due=?,failures=? WHERE type=? AND id=?").run(Date.now() + delay, failures, title.type, title.tmdbId)
    }
    db.exec("COMMIT")
    if (changed) readyRevision++
  } catch (error) { db.exec("ROLLBACK"); throw error }
}

export function readyTitleIdentities(type: TitleType) {
  const db = database()
  // data_version observes writes by other SQLite connections. The revision covers
  // writes through this connection, which do not change its data_version.
  const version = String(db.prepare("PRAGMA data_version").get()?.data_version) + ":" + readyRevision
  const cached = readyCache.get(type)
  if (cached?.version === version) return cached.identities
  // Match the exact catalog identity as well as the ID before selecting candidates.
  const rows = db.prepare(`SELECT m.id, m.identity FROM title_metadata m
    JOIN artwork a ON a.id = substr(json_extract(m.payload, '$.posterPath'), 14)
    AND '/api/artwork/' || a.id = json_extract(m.payload, '$.posterPath')
    WHERE m.type = ? AND m.completed = 1 AND length(a.bytes) > 0
    AND length(trim(json_extract(m.payload, '$.overview'))) > 0`).all(type)
  const identities = new Map(rows.map(row => [Number(row.id), String(row.identity)]))
  readyCache.set(type, { version, identities })
  return identities
}

export function titleIsReady(title: Title) {
  const row = database().prepare("SELECT completed FROM title_metadata WHERE type=? AND id=?").get(title.type, title.tmdbId)
  if (row?.completed !== 1) return false
  const saved = readTitleMetadata(title.type, title.tmdbId, title)
  return !!saved?.posterPath && !!saved.overview?.trim()
}

export function metadataProgress(catalog: Record<TitleType, Title[]>) {
  const db = database()
  const now = Date.now()
  const jobs = db.prepare("SELECT id, identity, due, failures FROM metadata_jobs WHERE type = ?")
  const records = db.prepare(`SELECT m.id, m.identity,
    CASE WHEN m.completed = 1 AND length(trim(json_extract(m.payload, '$.overview'))) > 0 AND a.id IS NOT NULL THEN 1 ELSE 0 END AS complete,
    CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END AS artwork FROM title_metadata m
    LEFT JOIN artwork a ON a.id = substr(json_extract(m.payload, '$.posterPath'), 14)
    AND '/api/artwork/' || a.id = json_extract(m.payload, '$.posterPath') AND length(a.bytes) > 0
    WHERE m.type = ?`)
  function coverage(type: TitleType) {
    // Historical records remain available to old saves but do not inflate current coverage.
    const current = new Map(catalog[type].map(title => [title.tmdbId, identity(title)]))
    const counts = { total: current.size, indexed: 0, attempted: 0, complete: 0, artwork: 0, due: 0, retrying: 0, staleJobs: 0 }
    for (const row of jobs.iterate(type)) {
      if (current.get(Number(row.id)) !== row.identity) { counts.staleJobs++; continue }
      counts.indexed++
      if (Number(row.due) <= now) counts.due++
      if (Number(row.failures) > 0) counts.retrying++
    }
    for (const row of records.iterate(type)) {
      if (current.get(Number(row.id)) !== row.identity) continue
      counts.attempted++
      counts.complete += Number(row.complete)
      counts.artwork += Number(row.artwork)
    }
    return { ...counts, remaining: counts.total - counts.complete, unindexed: counts.total - counts.indexed, unattempted: counts.total - counts.attempted }
  }
  const movies = coverage("movie")
  const tv = coverage("tv")
  const bytes = db.prepare("SELECT COALESCE(SUM(length(bytes)),0) AS bytes FROM artwork").get()
  const enabled = process.env.METADATA_SYNC_DISABLED !== "1" && (process.env.CATALOG_SYNC_DISABLED !== "1" || process.env.METADATA_SYNC_DISABLED === "0")
  return { enabled, queued: movies.indexed + tv.indexed, movies, tv, bytes: Number(bytes?.bytes ?? 0) }
}
