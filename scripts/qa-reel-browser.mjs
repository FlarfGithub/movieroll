import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { spawn, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createServer } from "node:net"
import { setTimeout as delay } from "node:timers/promises"
import sharp from "sharp"

// Run against an isolated production server and a fresh Chromium profile.
// CHROME_PATH points to an installed Chromium-compatible browser.
const chromePath = process.env.CHROME_PATH
assert.ok(chromePath, "Set CHROME_PATH to a Chromium browser executable")
const directory = mkdtempSync(join(tmpdir(), "movieroll-reel-qa-"))
async function availablePort() {
  const listener = createServer()
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve))
  const port = listener.address().port
  await new Promise(resolve => listener.close(resolve))
  return port
}
const port = await availablePort()
const debugPort = await availablePort()
const origin = `http://localhost:${port}`
const db = join(directory, "qa.db")
const env = { ...process.env, DATABASE_URL: "file:" + db, NEXTAUTH_URL: origin, NEXTAUTH_SECRET: randomBytes(32).toString("base64"), CATALOG_SYNC_DISABLED: "1", CATALOG_SYNC_FILE: db + ".catalog.json", NODE_ENV: "production" }
Object.assign(env, { RESEND_API_KEY: "", MAIL_FROM: "", EMAIL_VERIFICATION_REQUIRED: "0" })
const poster = id => `/api/artwork/${id.toString(16).padStart(64, "0")}`
const fixture = id => ({ type: "movie", tmdbId: id, title: `Fixture movie ${id}`, year: 2005, rating: 7.5, posterPath: poster(id), overview: `Fixture synopsis for ${id}.`, backdropPath: null, genreIds: [18], genres: ["Drama"] })
const winner = fixture(101)
const candidates = Array.from({ length: 10 }, (_, index) => fixture(101 + index))
const artwork = await sharp({ create: { width: 40, height: 60, channels: 3, background: "#456d50" } }).webp().toBuffer()
let server, browser, socket
const pending = new Map()
let sequence = 0
const providerErrors = []

async function until(check, timeout = 12000) {
  const expires = Date.now() + timeout
  while (Date.now() < expires) {
    try { const result = await check(); if (result) return result } catch { /* The page may still be starting. */ }
    await delay(100)
  }
  throw new Error("Timed out waiting for browser state")
}

function send(method, params = {}) {
  const id = ++sequence
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result.value
}

async function respond(event) {
  const url = new URL(event.request.url)
  let payload, type = "application/json", status = 200
  if (url.pathname === "/api/rolls") payload = JSON.stringify({ title: winner, candidates, historyError: false })
  else if (url.pathname === "/api/catalog") payload = JSON.stringify([fixture(201)])
  else if (url.pathname === "/api/titles/metadata") {
    const id = Number(url.searchParams.get("tmdbId"))
    await delay(350)
    payload = JSON.stringify({ overview: `Fixture synopsis for ${id}.`, posterPath: poster(id), source: "Wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/Film" })
  } else {
    await delay(650)
    type = "image/webp"
    // One candidate has a broken poster. It must not be animated into view.
    if (url.pathname === poster(104)) { status = 404; payload = "" }
    else payload = artwork
  }
  await send("Fetch.fulfillRequest", { requestId: event.requestId, responseCode: status,
    responseHeaders: [{ name: "Content-Type", value: type }, { name: "Cache-Control", value: "public, max-age=3600" }],
    body: Buffer.from(payload).toString("base64") })
}

try {
  const sync = spawnSync(process.execPath, ["scripts/sync-db.mjs"], { env, encoding: "utf8" })
  assert.equal(sync.status, 0, sync.stderr || sync.stdout)
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "localhost", "--port", String(port)], { env, stdio: "ignore" })
  await until(async () => (await fetch(origin + "/api/health")).ok)
  browser = spawn(chromePath, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--remote-debugging-port=" + debugPort, "--user-data-dir=" + join(directory, "browser"), "about:blank"], { stdio: "ignore" })
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find(item => item.type === "page"))
  socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }) })
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const request = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) request?.reject(new Error(message.error.message))
      else request?.resolve(message.result)
    } else if (message.method === "Fetch.requestPaused") void respond(message.params).catch(error => providerErrors.push(error.message))
  })
  await send("Page.enable")
  await send("Fetch.enable", { patterns: ["*/api/rolls", "*/api/catalog?*", "*/api/titles/metadata?*", "*/api/artwork/*"].map(urlPattern => ({ urlPattern })) })
  await send("Page.navigate", { url: origin })
  await until(() => evaluate('!!document.querySelector(".poster-card")'))
  await evaluate('document.querySelector(".poster-card").scrollIntoView({block:"center"})')
  await until(() => evaluate('document.querySelector(".poster-card .title-preview")?.textContent.includes("Fixture synopsis for 201")'))
  await evaluate('document.querySelector(".spin-button").click()')
  await until(() => evaluate('document.querySelector(".roulette-status")?.textContent.includes("Preparing posters")'))
  await until(() => evaluate('!!document.querySelector(".reel-track img[data-ready=true]")'))
  const before = await evaluate('getComputedStyle(document.querySelector(".reel-track")).transform')
  await delay(200)
  const track = await evaluate(`(() => {
    const track = document.querySelector('.reel-track');
    const images = [...track.querySelectorAll('img')];
    return { moved: getComputedStyle(track).transform, count: images.length,
      loaded: images.every(img => img.dataset.ready === 'true' && img.complete && img.naturalWidth > 0),
      broken: images.some(img => img.src.endsWith(${JSON.stringify(poster(104))})) };
  })()`)
  assert.notEqual(track.moved, before, "The decoded track actually moves")
  assert.ok(track.count >= 20 && track.loaded && !track.broken, "Every animated poster is decoded; failed candidate is excluded")
  await until(() => evaluate('document.querySelector(".reel-result .dialog-title")?.textContent === "Fixture movie 101"'))
  assert.ok(await evaluate('document.querySelector(".reel-result .title-description")?.textContent.includes("Fixture synopsis for 101")'), "The winning synopsis is already present")
  await evaluate('document.querySelector("[data-slot=dialog-close]")?.click()')
  await until(() => evaluate('!document.querySelector(".reel-result")'))
  await evaluate('document.querySelector(".credits-button").click()')
  await until(() => evaluate('document.querySelector("[data-slot=dialog-content]")?.textContent.includes("Made by Stan Eric Andrei (Flarf)")'))
  assert.deepEqual(providerErrors, [])
  console.log(`PASS: browser reel (${track.count} decoded images), unchanged winner, preloaded synopsis, card synopsis and project credits.`)
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) {
    console.error("Browser state:", await evaluate('({ url:location.href, text:document.body?.innerText.slice(0,800) })').catch(() => null))
  }
  if (providerErrors.length) console.error("Fixture errors:", providerErrors)
  throw error
} finally {
  socket?.close()
  browser?.kill()
  server?.kill()
  await delay(600)
  try { rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { console.warn("Temporary browser profile could not be removed:", directory) }
}
