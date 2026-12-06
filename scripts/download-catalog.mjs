import { stdout } from "node:process"
const response = await fetch(process.argv[2], { signal: AbortSignal.timeout(40000), redirect: "follow" })
if (response.status === 404) process.exit(44)
if (!response.ok) { console.error("HTTP " + response.status); process.exit(1) }
stdout.write(Buffer.from(await response.arrayBuffer()))
