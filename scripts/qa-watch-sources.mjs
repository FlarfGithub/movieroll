import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import ts from "typescript"

const require = createRequire(import.meta.url)
// Compile only the imported TypeScript modules for this standalone test.
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  })
  module._compile(compiled.outputText, filename)
}
const { watchmodeMatch, watchmodeOffers, streamingOffers, watchmodeAvailability, streamingAvailability } = require("../src/lib/watch-sources.ts")

const movie = { type: "movie", title: "Interstellar", year: 2014, tmdbId: 157336 }
const series = { type: "tv", title: "Example", year: 2020, tmdbId: 1000000001 }
const match = { id: 101, name: "Interstellar", type: "movie", year: 2014 }
const hit = { title_results: [match, { ...match, id: 102, year: 2025 }] }
assert.equal(watchmodeMatch(hit, movie), 101)
assert.equal(watchmodeMatch({ title_results: [match, { ...match, id: 2 }] }, movie), null)
assert.equal(watchmodeMatch({ title_results: [{ ...match, type: "tv_series" }] }, movie), null)
const rows = [
  { name: "Netflix", type: "sub", region: "US", web_url: "https://www.netflix.com/title/123" },
  { name: "Prime Video", type: "rent", region: "US", web_url: "https://www.amazon.com/dp/123" },
  { name: "Tubi", type: "free", region: "US", web_url: "https://tubitv.com/movies/123" },
  { name: "Wrong region", type: "buy", region: "RO", web_url: "https://example.com/movie" },
  { name: "Unsafe", type: "sub", region: "US", web_url: "javascript:alert(1)" },
  { name: "Local", type: "buy", region: "US", web_url: "https://127.0.0.1/admin" },
]
const offers = watchmodeOffers(rows, "US")
assert.equal(offers.streaming[0].name, "Netflix")
assert.equal(offers.rent[0].name, "Prime Video")
assert.equal(offers.free[0].name, "Tubi")
assert.equal(offers.buy.length, 1)
assert.equal(offers.buy[0].url, undefined)
assert.equal(offers.streaming[1].url, undefined)

const streamingRows = [{
  title: "Example", showType: "series", firstAirYear: 2020,
  streamingOptions: { ro: [
    { service: { name: "Max" }, type: "subscription", link: "https://www.max.com/show/123" },
    { service: { name: "Prime Video" }, type: "addon", addon: { name: "Paramount+" }, link: "https://www.amazon.com/gp/video/123" },
    { service: { name: "Google TV" }, type: "buy", price: { amount: "19.99", currency: "RON" }, link: "https://play.google.com/store/movies/details?id=123" },
  ], us: [{ service: { name: "Hulu" }, type: "subscription", link: "https://www.hulu.com/show/123" }] }
}]
const ro = streamingOffers(streamingRows, series, "RO")
assert.deepEqual(ro.streaming.map(r => r.name), ["Max", "Prime Video (Paramount+)"])
assert.equal(ro.buy[0].price, 19.99)
assert.equal(ro.buy[0].currency, "RON")
assert.equal(streamingOffers(streamingRows, { ...series, year: 2021 }, "RO").streaming.length, 0)
assert.equal(streamingOffers([...streamingRows, ...streamingRows], series, "RO").streaming.length, 0)
assert.equal(streamingOffers(streamingRows, series, "US").streaming[0].name, "Hulu")

// Simulate provider responses to verify request routing without consuming API credits.
process.env.WATCHMODE_API_KEY = "fixture-only"
process.env.STREAMING_AVAILABILITY_API_KEY = "fixture-only"
const calls = []
globalThis.fetch = async (input, options) => {
  const url = new URL(input)
  calls.push(url)
  assert.equal(options.headers["X-API-Key"], "fixture-only")
  assert.equal(url.searchParams.has("apiKey"), false)
  assert.equal(options.redirect, "error")
  if (url.hostname === "api.watchmode.com") {
    if (url.pathname === "/v1/search/") {
      assert.equal(url.searchParams.get("search_field"), "name")
      assert.equal(url.searchParams.get("search_value"), movie.title)
      return Response.json(hit)
    }
    assert.equal(url.pathname, "/v1/title/101/sources/")
    assert.equal(url.searchParams.get("regions"), "US")
    return Response.json(rows)
  }
  assert.equal(url.hostname, "api.movieofthenight.com")
  assert.equal(url.pathname, "/v4/shows/search/title")
  assert.equal(url.searchParams.get("title"), series.title)
  assert.equal(url.searchParams.get("country"), "ro")
  return Response.json(streamingRows)
}
assert.equal((await watchmodeAvailability(movie, "US")).streaming[0].name, "Netflix")
assert.equal((await streamingAvailability(series, "RO")).streaming[0].name, "Max")
assert.equal(calls.length, 3)
console.log("PASS: Watchmode and Streaming Availability fixtures, exact title/year/type matching, region isolation and URL validation")
