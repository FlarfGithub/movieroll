// Run a single real source update while the web server is stopped.
import { refreshCatalog, catalogSyncStatus } from "../src/lib/catalog-sync.ts"

if (!await refreshCatalog()) throw new Error("Catalog updates are disabled or another refresh is in progress.")
const status = catalogSyncStatus()
console.log(JSON.stringify(status, null, 2))
if (status.sources.some(source => source.enabled && source.error)) process.exitCode = 1
