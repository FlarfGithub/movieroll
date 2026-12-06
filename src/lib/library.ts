import { Prisma } from "@/generated/prisma/client"
import { prisma } from "./db"
import { existingArtwork, readTitleMetadata } from "./metadata-store"
import { titleGenres, type Title } from "./titles"
import { visibleMember, watchlistMember } from "./member-visibility"

function yearDate(year: number | null) {
  return year === null ? null : new Date(Date.UTC(year, 0, 1))
}

export async function storeTitle(pick: Title) {
  const details = {
    tmdbId: pick.tmdbId,
    posterPath: pick.posterPath,
    backdropPath: pick.backdropPath,
    overview: pick.overview,
    voteAverage: pick.rating,
    ratingSource: pick.ratingSource,
    voteCount: pick.voteCount,
    catalogGenresJson: JSON.stringify(titleGenres(pick)),
  }
  const update = {
    posterPath: pick.posterPath ?? undefined, backdropPath: pick.backdropPath ?? undefined, overview: pick.overview ?? undefined,
    voteAverage: pick.rating ?? undefined, ratingSource: pick.rating !== null ? pick.ratingSource : undefined, voteCount: pick.voteCount,
    catalogGenresJson: titleGenres(pick).length ? JSON.stringify(titleGenres(pick)) : undefined,
  }
  if (pick.type === "movie") {
    const movie = await prisma.movie.upsert({
      where: { tmdbId: pick.tmdbId },
      create: { ...details, title: pick.title, releaseDate: yearDate(pick.year) },
      update: { ...update, title: pick.title, releaseDate: yearDate(pick.year) ?? undefined },
    })
    return { movieId: movie.id }
  }
  const tv = await prisma.tVSeries.upsert({
    where: { tmdbId: pick.tmdbId },
    create: { ...details, name: pick.title, firstAirDate: yearDate(pick.year) },
    update: { ...update, name: pick.title, firstAirDate: yearDate(pick.year) ?? undefined },
  })
  return { tvSeriesId: tv.id }
}

const mediaSelect = {
  movie: { select: { tmdbId: true, title: true, releaseDate: true, voteAverage: true, overview: true, posterPath: true, backdropPath: true, ratingSource: true, voteCount: true, catalogGenresJson: true } },
  tvSeries: { select: { tmdbId: true, name: true, firstAirDate: true, voteAverage: true, overview: true, posterPath: true, backdropPath: true, ratingSource: true, voteCount: true, catalogGenresJson: true } },
} as const

const userPublic = { username: true, name: true, avatar: true } as const

export async function savedTitles(userId: string, page = 1, watched?: boolean) {
  const rows = await prisma.watchlistItem.findMany({
    where: { userId, ...(watched === undefined ? {} : { watchedAt: watched ? { not: null } : null }) },
    select: { id: true, addedAt: true, watchedAt: true, ...mediaSelect },
    orderBy: [{ addedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * 24,
    take: 25,
  })
  return {
    items: rows.slice(0, 24).flatMap(({ id, addedAt, watchedAt, movie, tvSeries }) => {
      const media = movie ?? tvSeries
      if (!media) return []
      const title = movie?.title ?? tvSeries!.name
      const year = (movie?.releaseDate ?? tvSeries?.firstAirDate)?.getUTCFullYear() ?? null
      const meta = readTitleMetadata(movie ? "movie" : "tv", media.tmdbId, { title, year })
      return [{
        id,
        addedAt,
        watchedAt,
        tmdbId: media.tmdbId,
        type: movie ? "movie" as const : "tv" as const,
        title,
        year,
        rating: media.voteAverage,
        ratingSource: media.ratingSource,
        posterPath: meta?.posterPath ?? existingArtwork(media.posterPath),
        overview: meta?.overview ?? media.overview,
      }]
    }),
    hasNext: rows.length > 24,
  }
}

export async function publicProfile(username: string, viewerId?: string) {
  return prisma.user.findFirst({
    where: { username, ...visibleMember(viewerId) },
    select: { id: true, username: true, name: true, bio: true, avatar: true, isAdmin: true, watchlistPrivate: true, createdAt: true, _count: { select: { rolls: true, watchlist: true, posts: true } } },
  })
}

export async function activity(userId?: string, onlyUser?: string, following = false, page = 1, review?: { type: Title["type"]; id: number }) {
  const member = visibleMember(userId, !onlyUser)
  const by = { user: { ...member, ...(onlyUser ? { id: onlyUser } : {}), ...(following ? { followers: { some: { followerId: userId ?? "" } } } : {}) } }
  const interactions = {
    user: { select: userPublic },
    _count: { select: { likes: { where: { user: visibleMember(userId) } } } },
    likes: { where: { userId: userId ?? "" }, select: { id: true }, take: 1 },
  } as const

  // Page the combined timeline in SQLite before fetching full rows.
  const ownerFilter = onlyUser ? Prisma.sql`AND u.id = ${onlyUser}` : Prisma.empty
  const followingFilter = following ? Prisma.sql`AND EXISTS (SELECT 1 FROM follows f WHERE f.followingId = u.id AND f.followerId = ${userId ?? ""})` : Prisma.empty
  const restrictions = userId ? Prisma.sql`AND NOT EXISTS (SELECT 1 FROM member_restrictions r WHERE (r.ownerId = u.id AND r.targetId = ${userId} AND r.kind = 'BLOCK') OR (r.ownerId = ${userId} AND r.targetId = u.id AND (r.kind = 'BLOCK' OR (${!onlyUser} AND r.kind = 'MUTE'))))` : Prisma.empty
  const privacy = Prisma.sql`AND (u.watchlistPrivate = 0 OR u.id = ${userId ?? ""})`
  const scope = Prisma.sql`JOIN users u ON u.id = a.userId WHERE u.isActive = 1 AND u.isBanned = 0 ${ownerFilter} ${followingFilter} ${restrictions}`
  const keys = await prisma.$queryRaw<{ id: string; kind: string }[]>(Prisma.sql`
    SELECT id, kind FROM (
      ${review ? Prisma.sql`SELECT a.id, 'post' AS kind, a.createdAt AS timestamp FROM posts a ${scope} AND a.parentId IS NULL AND a.titleType = ${review.type} AND a.titleId = ${review.id}` : Prisma.sql`
      SELECT a.id, 'roll' AS kind, a.spunAt AS timestamp FROM rolls a ${scope}
      UNION ALL SELECT a.id, 'watchlist', a.addedAt FROM watchlist_items a ${scope} ${privacy}
      UNION ALL SELECT a.id, 'post', a.createdAt FROM posts a ${scope} AND a.parentId IS NULL`}
    ) ORDER BY timestamp DESC, id DESC, kind DESC LIMIT 21 OFFSET ${(page - 1) * 20}
  `)
  const ids = (kind: string) => keys.slice(0, 20).filter(row => row.kind === kind).map(row => row.id)
  const [rolls, saves, posts] = await Promise.all([
    prisma.roll.findMany({
      where: { ...by, id: { in: ids("roll") } },
      select: { id: true, title: true, posterPath: true, overview: true, year: true, rating: true, spunAt: true, tvSeriesId: true, movie: { select: { tmdbId: true } }, tvSeries: { select: { tmdbId: true } }, userId: true, ...interactions },
      orderBy: [{ spunAt: "desc" }, { id: "desc" }],
    }),
    prisma.watchlistItem.findMany({
      where: { ...by, id: { in: ids("watchlist") }, user: { AND: [by.user, watchlistMember(userId)] } },
      select: { id: true, addedAt: true, userId: true, ...mediaSelect, ...interactions },
      orderBy: [{ addedAt: "desc" }, { id: "desc" }],
    }),
    prisma.post.findMany({
      where: { ...by, id: { in: ids("post") } },
      select: { id: true, body: true, title: true, titleType: true, titleId: true, rating: true, spoiler: true, editedAt: true, createdAt: true, userId: true,
        ...interactions, _count: { select: { ...interactions._count.select, replies: { where: { user: visibleMember(userId) } } } } },
    }),
  ])

  const rolled = rolls.map((roll) => {
    const id = roll.movie?.tmdbId ?? roll.tvSeries?.tmdbId
    const meta = id ? readTitleMetadata(roll.tvSeriesId ? "tv" : "movie", id, { title: roll.title, year: roll.year }) : null
    return ({
    id: roll.id, type: "roll" as const, username: roll.user.username, userName: roll.user.name, avatar: roll.user.avatar,
    title: roll.title, posterPath: meta?.posterPath ?? existingArtwork(roll.posterPath), overview: meta?.overview ?? roll.overview, year: roll.year, rating: roll.rating,
    contentType: roll.tvSeriesId ? "tv" as const : "movie" as const, tmdbId: roll.movie?.tmdbId ?? roll.tvSeries?.tmdbId ?? null, own: roll.userId === userId, createdAt: roll.spunAt,
    likeCount: roll._count.likes, isLiked: roll.likes.length > 0,
  })})
  const saved = saves.flatMap((item) => {
    const media = item.movie ?? item.tvSeries
    if (!media) return []
    const title = item.movie?.title ?? item.tvSeries!.name
    const year = (item.movie?.releaseDate ?? item.tvSeries?.firstAirDate)?.getUTCFullYear() ?? null
    const meta = readTitleMetadata(item.movie ? "movie" : "tv", media.tmdbId, { title, year })
    return [{
      id: item.id, type: "watchlist" as const, username: item.user.username, userName: item.user.name, avatar: item.user.avatar,
      title, posterPath: meta?.posterPath ?? existingArtwork(media.posterPath), overview: meta?.overview ?? media.overview,
      year, rating: media.voteAverage,
      contentType: item.movie ? "movie" as const : "tv" as const, tmdbId: media.tmdbId, own: item.userId === userId, createdAt: item.addedAt,
      likeCount: item._count.likes, isLiked: item.likes.length > 0,
    }]
  })

  const written = posts.map(post => ({
    id: post.id, type: "post" as const, username: post.user.username, userName: post.user.name, avatar: post.user.avatar,
    title: post.title ?? "Post", posterPath: null, overview: null, year: null, rating: post.rating,
    tmdbId: post.titleId, contentType: post.titleType === "tv" ? "tv" as const : "movie" as const,
    own: post.userId === userId, createdAt: post.createdAt, likeCount: post._count.likes, isLiked: post.likes.length > 0,
    body: post.body, spoiler: post.spoiler, replyCount: post._count.replies, editedAt: post.editedAt,
  }))
  const all = [...rolled, ...saved, ...written]
  return { items: keys.slice(0,20).flatMap(key => all.find(item => item.id === key.id && item.type === key.kind) ?? []), hasNext: keys.length > 20 }
}

export async function storedTitle(type: Title["type"], tmdbId: number): Promise<Title | null> {
  const movie = type === "movie" ? await prisma.movie.findUnique({ where: { tmdbId }, select: mediaSelect.movie.select }) : null
  const tv = type === "tv" ? await prisma.tVSeries.findUnique({ where: { tmdbId }, select: mediaSelect.tvSeries.select }) : null
  const match = movie ?? tv
  if (!match) return null

  return {
    type, tmdbId, title: movie?.title ?? tv!.name, overview: match.overview, posterPath: match.posterPath,
    backdropPath: match.backdropPath, year: (movie?.releaseDate ?? tv?.firstAirDate)?.getUTCFullYear() ?? null,
    rating: match.voteAverage, ratingSource: match.ratingSource ?? "Recorded rating", voteCount: match.voteCount ?? undefined, genreIds: [],
    genres: match.catalogGenresJson ? JSON.parse(match.catalogGenresJson) as string[] : undefined,
  }
}
