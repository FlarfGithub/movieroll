import { Discovery } from "@/components/discovery"
import { catalogOptions, catalogStats, findTitle, hasCompleteMetadata, titleKeySchema } from "@/lib/catalog"
import { takeAttempt } from "@/lib/credentials"
import { storedTitle } from "@/lib/library"
import type { Title } from "@/lib/titles"

export default async function Home({ searchParams }: PageProps<"/">) {
  const { title, imdb } = await searchParams
  const [type, id] = typeof title === "string" ? title.split("-") : []
  const key = titleKeySchema.safeParse({ type, tmdbId: Number(id), imdbId: typeof imdb === "string" ? imdb : undefined })
  let initialTitle: Title | null = null

  if (key.success) {
    const { type, tmdbId, imdbId } = key.data
    if (takeAttempt("details:all", 180, 60_000)) {
      const found = await findTitle(type, tmdbId, imdbId).catch(() => null)
      if (found && hasCompleteMetadata(found)) initialTitle = found
    }
    initialTitle ??= await storedTitle(type, tmdbId)
  }

  return <Discovery initialTitle={initialTitle} options={catalogOptions()} stats={catalogStats()} />
}
