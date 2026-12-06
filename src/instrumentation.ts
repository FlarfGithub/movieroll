export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    if (process.env.NODE_ENV === "production") {
      const secret = process.env.NEXTAUTH_SECRET
      const origin = new URL(process.env.NEXTAUTH_URL ?? "invalid")
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
      // HTTP is only permitted for an explicit loopback development or QA server.
      if (!secret || secret.length < 32 || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash || (origin.protocol !== "https:" && !(local && origin.protocol === "http:"))) {
        throw new Error("Production requires a strong NEXTAUTH_SECRET and a valid HTTPS NEXTAUTH_URL (HTTP loopback is allowed).")
      }
    }
    const { startCatalogScheduler } = await import("./lib/catalog-sync")
    startCatalogScheduler()
    const { startMetadataWorker } = await import("./lib/metadata-worker")
    startMetadataWorker()
  }
}
