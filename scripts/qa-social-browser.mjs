import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { spawn, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createServer } from "node:net"
import { setTimeout as delay } from "node:timers/promises"

// Every account, post and moderation decision lives in a disposable database.
const chromePath = process.env.CHROME_PATH
assert.ok(chromePath, "Set CHROME_PATH to a Chromium browser executable")
const directory = mkdtempSync(join(tmpdir(), "movieroll-social-qa-"))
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
const password = randomBytes(24).toString("base64url")
let server, browser, socket
let sequence = 0
const pending = new Map()

async function until(check, label, timeout = 20000) {
  const expires = Date.now() + timeout
  while (Date.now() < expires) {
    try { if (await check()) return } catch { /* The browser may be navigating. */ }
    await delay(100)
  }
  throw new Error("Timed out waiting for " + label)
}
function send(method, params = {}) {
  const id = ++sequence
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true, awaitPromise: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result.value
}
const q = JSON.stringify
const has = value => evaluate(`!!document.body?.innerText.includes(${q(value)})`)
const see = value => until(() => has(value), value)
const exists = selector => until(() => evaluate(`!!document.querySelector(${q(selector)})`), selector)
async function click(selector) {
  await exists(selector)
  await until(() => evaluate(`(() => {const e=document.querySelector(${q(selector)}); if (!e || e.disabled) return false; e.click(); return true})()`), selector + " enabled")
}
async function button(label, scope = "body") {
  await until(() => evaluate(`(() => {const e=[...(document.querySelector(${q(scope)})?.querySelectorAll('button') ?? [])].find(b=>b.textContent.trim()===${q(label)}); if (!e || e.disabled) return false; e.click(); return true})()`), label + " button")
}
async function fill(selector, value) {
  await exists(selector)
  await evaluate(`(() => {const e=document.querySelector(${q(selector)}); e.focus(); e.select()})()`)
  await send("Input.insertText", { text: value })
  assert.equal(await evaluate(`document.querySelector(${q(selector)}).value`), value)
}
async function navigate(path, expected) {
  await send("Page.navigate", { url: origin + path })
  await until(() => evaluate(`location.pathname+location.search===${q(path)} && document.readyState==='complete'`), path)
  if (expected) await see(expected)
  // Give client components a chance to hydrate after a full navigation.
  await delay(350)
}
async function account(username, signup) {
  await send("Network.clearBrowserCookies")
  await navigate(`/auth/${signup ? "signup" : "signin"}?callbackUrl=%2Ffeed`)
  if (signup) await fill("#username", username)
  await fill("#email", `${username}@example.test`)
  await fill("#password", password)
  await button(signup ? "Create account" : "Sign in", "form")
  await until(() => evaluate('location.pathname === "/feed" && !!document.querySelector("#post-community")'), username + " signed in")
  await delay(300)
}

try {
  const sync = spawnSync(process.execPath, ["scripts/sync-db.mjs"], { env, encoding: "utf8" })
  assert.equal(sync.status, 0, sync.stderr || sync.stdout)
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "localhost", "--port", String(port)], { env, stdio: "ignore" })
  await until(async () => (await fetch(origin + "/api/health")).ok, "production server")
  browser = spawn(chromePath, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--remote-debugging-port=" + debugPort, "--user-data-dir=" + join(directory, "browser"), "about:blank"], { stdio: "ignore" })
  let page
  await until(async () => (page = (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find(item => item.type === "page")), "Chromium")
  socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }) })
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data)
    if (!message.id) return
    const request = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) request?.reject(new Error(message.error.message))
    else request?.resolve(message.result)
  })
  await send("Page.enable")
  await send("Network.enable")
  await navigate("/admin", "Administrator access required")
  await account("fixture_admin", true)
  await navigate("/admin", "Manage account access")
  await account("fixture_author", true)
  await navigate("/admin", "Administrator access required")
  await navigate("/feed")
  await fill("#post-community", "Fixture community post")
  await button("Post")
  await see("Fixture community post")
  await account("fixture_reader", true)
  await see("Fixture community post")
  await click('[aria-label="Show replies"]')
  await fill('textarea[id^="post-"]:not(#post-community)', "Fixture first reply")
  await button("Reply")
  await see("Fixture first reply")
  await click('[aria-label="Edit reply"]')
  await fill('textarea[aria-label="Edit reply"]', "Fixture edited reply")
  await button("Save reply")
  await see("Fixture edited reply")
  await click('[aria-label="Delete reply"]')
  await see("Delete reply?")
  await button("Cancel", '[role="dialog"]')
  await until(() => evaluate('!document.querySelector("[role=dialog]")'), "delete cancellation")
  await see("Fixture edited reply")
  console.log("PASS: guest and member admin denial, first admin, post, reply, editing and delete cancellation")

  await account("fixture_author", false)
  await click('[aria-label="Show replies"]')
  await button("Load replies")
  await see("Fixture edited reply")
  await click('[aria-label="Like reply"]')
  await exists('[aria-label="Unlike reply"]')
  await click('[aria-label="Report reply"]')
  await fill('textarea[id^="reply-reason-"]', "Fixture report for moderation review")
  await button("Send report", '[role="dialog"]')
  await exists('[aria-label="Reply reported"]:disabled')
  await account("fixture_admin", false)
  await navigate("/admin?tab=reports", "Fixture report for moderation review")
  await see("Fixture edited reply")
  await button("Remove activity")
  await fill("#decision-note", "Fixture moderator decision")
  await button("Remove content", '[role="alertdialog"]')
  await see("No reports match these filters.")
  await navigate("/admin?tab=history", "Fixture moderator decision")
  console.log("PASS: reply like, report, moderation removal and audit history")

  await account("fixture_reader", false)
  await navigate("/moderation", "Activity removed after moderation review.")
  await see("Fixture edited reply")
  assert.equal(await has("Fixture moderator decision"), false, "Internal audit note stays private")
  await fill('textarea[name="statement"]', "Fixture request for a second review")
  await button("Request review")
  await see("Awaiting review")
  await account("fixture_admin", false)
  await navigate("/admin?tab=content-appeals", "Fixture request for a second review")
  await button("Accept appeal")
  await fill('textarea[name="decision"]', "Fixture appeal decision")
  await button("Confirm acceptance")
  await until(() => evaluate('!document.querySelector("textarea[name=decision]")'), "appeal decision")
  await account("fixture_reader", false)
  await navigate("/moderation", "Appeal accepted")
  await see("Fixture appeal decision")
  await navigate("/feed", "Fixture community post")
  await click('[aria-label="Show replies"]')
  await button("Load replies")
  await see("No replies yet.")
  assert.equal(await has("Fixture edited reply"), false)
  console.log("PASS: private moderation notice, appeal submission and acceptance, removed reply stays removed")
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) console.error("Browser state:", await evaluate('({ url:location.href, text:document.body?.innerText.slice(0,1200) })').catch(() => null))
  throw error
} finally {
  socket?.close()
  browser?.kill()
  server?.kill()
  await delay(600)
  try { rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { console.warn("Temporary browser profile could not be removed:", directory) }
}
