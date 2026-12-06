export const reportKinds = {
  post: "Posts and replies",
  roll: "Rolls",
  watchlist: "Watchlist activity",
  "profile-name": "Display names",
  "profile-bio": "Bios",
  "profile-avatar": "Profile pictures",
  "profile-username": "Usernames",
} as const

export const reportStatuses = { OPEN: "Open", REMOVED: "Removed", DISMISSED: "Dismissed", ALL: "All statuses" } as const

export type ReportFilters = {
  status: keyof typeof reportStatuses
  kind: keyof typeof reportKinds | "all"
  order: "oldest" | "newest"
  q: string
}

export function reportFilters(params: Record<string, unknown>): ReportFilters {
  const { status, kind, order, q } = params
  return {
    status: typeof status === "string" && Object.hasOwn(reportStatuses, status) ? status as ReportFilters["status"] : "OPEN",
    kind: typeof kind === "string" && Object.hasOwn(reportKinds, kind) ? kind as ReportFilters["kind"] : "all",
    order: order === "newest" ? "newest" : "oldest",
    q: typeof q === "string" ? q.trim().slice(0, 100) : "",
  }
}
