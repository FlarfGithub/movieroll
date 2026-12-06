# 🎬 MovieRoll - Vintage Film Discovery App

Ever spent more time deciding what to watch than actually watching it? MovieRoll is a film and TV discovery app built around an animated movie roll. Spin it, find something new, save it for later and share your thoughts with other movie lovers.

**Made by Stan Eric Andrei (Flarf)**

## 📸 Showcase

### Film discovery

![MovieRoll discovery interface](./site.PNG)

### Community feed

![MovieRoll social feed](./feed.PNG)

### Personal watchlist

![MovieRoll watchlist](./watchlist.PNG)

### Automatic metadata library

![MovieRoll automatic library dashboard](./autolibrary.PNG)

## ✨ Features

### 🎯 Core Functionality

- **🎰 Vintage Camera Roll Interface:** Spin for a random film or TV series, with preloaded posters, sound effects and the option to reveal your pick early.
- **🎬 Independent Movie Catalog:** A large, regularly updated library of movies and series from MovieLens, TVmaze, Wikipedia and Wikidata. No IMDb or TMDb API keys required.
- **⭐ Smart Filtering:** Narrow your roll by genre, decade, exact release year and minimum rating. All discovery titles have downloaded artwork and a synopsis, including unrated releases.
- **🔍 Title Search:** Find a specific movie or series by name and release year, with paginated results.
- **📺 Where to Watch:** Search Google or JustWatch for the selected title and country. Optional streaming integrations show available subscription, rental, purchase and free offers.
- **❤️ Personal Watchlist:** Save your discoveries, mark titles as watched or unwatched and keep track of what to watch next.
- **🖼️ Local Artwork & Synopses:** Posters and descriptions are downloaded and stored in a persistent library so the site can display them without scraping the web while you browse.

### 👥 Community & Profiles

- **👤 Personal Profiles:** Upload a profile picture, write a bio and show your watchlist, activity, follower counts and member statistics.
- **📱 Social Feed:** Discover what the community is rolling, saving and discussing. Follow other members or browse the whole community.
- **💬 Posts & Replies:** Share a quick rant, recommendation or film discussion, reply to other members, and edit or delete your own posts.
- **📝 Film & TV Reviews:** Mark a title as watched to publish a review with an optional 1–10 rating and spoiler warning. Every title has its own community reviews page.
- **👍 Social Interaction:** Like rolls, watchlist items, posts and replies, and report inappropriate content.
- **Privacy & community controls:** Keep your watchlist private, mute members in discovery feeds, or block members to prevent follows, likes, replies and mutual visibility while signed in. Manage restrictions from your own profile. Public reviews and rolls remain public to guests.
- **Account deletion:** Regular members can permanently delete their own account from their profile, using their current password and an explicit confirmation. This removes their social content, replies to their threads, saved titles and connections, and invalidates their sessions. Report evidence and moderation records are retained; administrator accounts and accounts with administrator audit history are protected.
- **📄 Pagination:** Browse longer feeds, member directories, profile activity, watchlists, reviews and reply threads page by page.

### 🔐 Security & Moderation

- **🔐 Secure Authentication:** NextAuth.js session management, scrypt password hashing and automatic upgrades of compatible legacy bcrypt hashes.
- **🛡️ Administrator Profiles:** The first account registered on an empty database automatically becomes an administrator. Administrator profiles have a visible badge, and the Moderation section is available to signed-in administrators.
- **⚙️ Admin Panel:** Search accounts, ban or reinstate users, delete accounts, and clear individual display names, bios or profile pictures without deleting the account.
- **🚩 Reports:** Report posts, reviews, replies, rolls, watchlist activity and profile fields. Moderators can search by username, report ID, reason or reported text, filter by content type and status, sort by submission date, and page through open or resolved cases. Open reports show original and current evidence; closed cases link to the decision audit. Username reports are handled with account moderation. Reports remain in the queue if the reporter's account is deleted.
- **📝 Moderation Logs:** Review who took an action, the affected account or content, the reason and the decision. Banned accounts lose access and their public activity is hidden.
- **Ban appeals:** From the sign-in page, banned members can verify their credentials, submit one appeal per ban, and check its outcome without obtaining a signed-in session. Administrators can review open and resolved appeals, record a decision and restore access for the specific ban under appeal. Manual reinstatement or account deletion closes pending appeals. Decisions are recorded in the audit log; deleted content cannot be restored by this feature.
- **Content appeals:** Signed-in members can open My moderation decisions from their own profile to review new moderator removals and cleared profile fields, including replies removed with a thread. Each notice belongs to the original account and allows one appeal. Administrators review the paginated queue and record an acceptance or rejection with a reason visible to the member. Acceptance corrects the decision record; it does not recreate deleted activity or overwrite a newer profile. Avatar notices keep a fingerprint instead of another copy of the picture. Reporter identities and private report notes stay private. Older removals have no retroactive notices.
- **⚠️ Content Filtering:** Server-side checks reject a small set of explicit offensive words in usernames, display names, bios, posts, reviews, replies and edits. The filter is a basic safeguard; context-dependent abuse and images still require human review.
- **🔄 Live Catalog Management:** Refresh the catalog manually and monitor source errors, update queues and artwork download progress.
- **🧰 Server-Side Protection:** Validated input, ownership checks, request origin and CSRF checks, a nonce-based content security policy, bounded uploads and rate limits. Profile pictures are re-encoded as WebP.

### 🎨 Design & Experience

- **🎭 Retro Film Aesthetic:** A dark cinema-inspired interface with film imagery, vintage typography and a text-only MovieRoll logo.
- **📱 Responsive Design:** Designed for desktop and mobile, with touch-friendly controls.
- **✨ Smooth Animations:** The reel prepares and decodes artwork before moving; the winning synopsis is prepared before the reveal. Missing posters use a stable placeholder.
- **🔊 Reel Sounds:** Optional sound effects with a remembered preference and support for the system reduced-motion setting.
- **🎞️ Distinct Authentication Screens:** Different cinema-themed backgrounds for signing in and creating an account.

## 🚀 Quick Start

### Prerequisites

- Node.js 24 LTS (recommended), Node.js 22.13+ on the 22 line, or a supported newer release
- npm
- Python 3 (optional, for rebuilding the full catalog)

### Installation

```sh
git clone https://github.com/FlarfGithub/movieroll.git
cd movieroll
npm ci
npm run setup
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and create your first account. Setup generates Prisma Client, prepares an empty `db/local-movieroll.db` on a fresh checkout and creates `.env` with a random session secret if one doesn't exist. Existing settings and database records are preserved.

Each installation has its own accounts, sessions, watchlists, reviews and moderation history. The repository ships the base movie and TV title indexes, their source notices, and the database schema. Downloaded artwork, synopsis caches, local database files, backups, secrets, build output and installed dependencies are created locally and excluded from Git. No API keys are needed for basic discovery. The first poster and synopsis downloads start automatically once the server runs; allow the library time to populate before rolling titles.

For a production build:

```sh
npm run build
npm start
```

Register the first account before exposing a fresh installation publicly. On an existing installation, you can grant an active account administrator access from the server with `npm run db:admin -- YOUR_USERNAME`.

## 🎥 How MovieRoll Gets Its Movies

MovieRoll has two separate jobs running on the server: keeping the title catalog current and filling in the artwork and synopsis library. This keeps the discovery experience responsive, even when a provider is slow or temporarily unavailable.

### 1. Building and updating the catalog

- **MovieLens 32M** supplies the initial film index and audience ratings, converted from a five-point scale to ten.
- **TVmaze** supplies the TV series index, show information and its existing ten-point audience ratings.
- **Wikipedia and Wikidata** discover newer films and supplement release information and genres. Titles without a reliable rating are marked as unrated.

The live catalog refreshes on startup and roughly every ten minutes. The TVmaze queue can drain every two minutes without increasing the scheduled Wikipedia request frequency. MovieRoll checks TVmaze for changed shows and rotates through recent film release years using Wikipedia and Wikidata. If either catalog source returns HTTP 429 or 503, its saved cooldown respects Retry-After with a minimum of ten minutes; manual refresh also respects that cooldown. Existing MovieLens ratings are preserved. The last successful catalog, cursor, cooldowns and pending updates are written to `db/discovery/live.json`, so an upstream outage doesn't wipe the library.

### 2. Downloading posters and synopses

On startup, a separate metadata worker queues the existing catalog. When the live catalog receives a new title or a changed record, it adds or updates that title in the same persistent queue.

```text
MovieLens / TVmaze / Wikipedia / Wikidata
                    |
          Local title catalog + live updates
                    |
          Persistent metadata download queue
                    |
       Wikipedia / Apple TV Store / TVmaze
                    |
        Match title + year + format
                    |
        SQLite poster and synopsis library
                    |
          Discovery, watchlists, community
```

The worker matches titles before downloading metadata, saves descriptions and source references, and converts supported posters into WebP. Images are stored by SHA-256 hash in `db/discovery/artwork.db`, along with the metadata and job queue. The app serves them through `/api/artwork/[id]` with immutable browser caching.

The metadata library and browser cache also match the title name and release year, so a changed catalog record cannot supply the wrong poster or synopsis to an older roll. A title becomes discoverable only when its matching synopsis and actual image bytes are present. The site refreshes the available filters and ready-title count while browsing.

Downloads happen in bounded batches (up to two films and four TV shows per 15-second cycle), prioritizing recent and popular titles while also working through older ones. Missing fields are retried with backoff, provider rate limits are respected, and completed records are periodically revisited. Rating and popularity changes do not reset existing retry schedules. Missing cached artwork is requeued for repair. Previously downloaded data survives restarts and temporary failures.

The first backfill is large and takes time. Not every obscure title has a matching image or synopsis, and upstream providers can rate-limit requests. Check **Moderation → Live catalog** for progress. Keep the server running to continue downloading, or set `METADATA_SYNC_DISABLED=1` to pause the worker.

The dashboard reports coverage against the current catalog separately for movies and TV, including ready titles, missing posters or descriptions, unattempted titles, indexing, due work and retries. Retired catalog entries leave the download queue; stored images and older title records are retained. The download setting is shown separately from live catalog refreshes.

### 3. Picking a title

The server randomly samples from the completed local library using your filters and avoids recently rolled titles where possible. Search, featured titles, recent releases, random endpoints and new watchlist saves all require downloaded posters and synopses. Existing saved titles and historical activity remain accessible. The reel starts after its winning poster and decorative artwork have been decoded; if the winning image cannot load, you can retry. **Any rating** includes unrated titles by default.

### 4. Finding somewhere to watch

Every title includes a Google search and regional JustWatch link without any API setup. The public Apple iTunes Search API and TVmaze also supply film store offers and original TV network information where available. For wider regional streaming coverage, configure optional server-only keys in `.env`:

| Variable | Provider |
| --- | --- |
| `WATCHMODE_API_KEY` | Watchmode |
| `STREAMING_AVAILABILITY_API_KEY` | Streaming Availability API |
| `STREAMING_AVAILABILITY_RAPIDAPI_KEY` | RapidAPI alternative |

Availability results are cached for five minutes. Coverage varies by country and provider plan; TV networks alone do not prove regional streaming availability. MovieRoll links to viewing services and does not host films or series.

## 🛠️ Under the Hood

| Part | Technology |
| --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript |
| Styling | Tailwind CSS 4, shadcn/ui, Radix UI, Lucide |
| Authentication | NextAuth.js, scrypt, JWT sessions |
| Database | Prisma 7, SQLite, better-sqlite3 adapter |
| Image processing | Sharp, WebP, SHA-256 content addressing |
| Catalog and metadata | Local index files, SQLite job queue, Node.js workers |

### Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Build and run the production server |
| `npm run db:push` | Apply compatible database schema changes |
| `npm run db:admin -- USERNAME` | Grant administrator access to an active account |
| `npm run catalog:refresh` | Rebuild the base MovieLens and TVmaze indexes (requires Python) |
| `npm run catalog:live` | Run one live refresh batch with the server stopped |
| `npm run lint` / `npm run typecheck` | Check code quality and types |
| `npm run qa` | Check metadata eligibility, queue retries, repair and discovery APIs against an isolated production build |
| `npm run qa:watch` | Check optional availability sources |
| `npm run qa:backup` | Verify catalog and SQLite backup recovery in an isolated fixture, including corruption detection |
| `npm run qa:browser` | Check the production reel and image preload in Chromium (`CHROME_PATH` must point to a browser executable) |
| `npm run qa:browser:social` | Check account access, replies, reporting, moderation and appeals in Chromium with a temporary database (requires a production build and `CHROME_PATH`) |
| `npm audit --audit-level=low` | Check dependency advisories |

`CATALOG_SYNC_DISABLED=1` disables automatic catalog refreshes and, by default, the metadata worker. Existing data remains available. To rebuild the base indexes, the importer replaces each index only after a successful download. Numeric title IDs are retained for existing saved titles and shared links.

The home page and `/api/health` distinguish a current catalog, partial source availability, a stale saved snapshot, a pending first refresh, and disabled updates. A source must have a successful refresh within the last 30 minutes and no recorded error to count as current. Catalog browsing stays available during outages; the administrator panel shows which source needs attention.

## 📦 Deployment Notes

### Deploy your own instance

Use a persistent Linux or Windows server with Node.js 24 LTS and npm. Clone the repository, run `npm ci` and `npm run setup` as above, and edit the generated `.env` (see `.env.example`). Keep the generated `NEXTAUTH_SECRET` private; set `NEXTAUTH_URL` to your public HTTPS origin, for example `https://movies.example.com`. Run `npm run build` and `npm start` from the repository directory. The production server binds to localhost on port 3000 by default. Use a trusted HTTPS reverse proxy with request size/time limits and per-IP rate limits, and keep the application port private. Run the server as a dedicated service with automatic restart on your host.

For the first administrator, keep the deployment private until you have registered your own account. The first registration on an empty database receives administrator access automatically. The application requires a long-lived Node process and persistent writable SQLite storage; a static GitHub Pages deployment or an ephemeral serverless instance is not suitable.

Never commit `.env`, databases, backup files or downloaded metadata to your fork. For a fresh install, the setup command and background workers create these automatically; keep the two base catalog JSON files and their attribution notice in the source checkout.

Keep `db/local-movieroll.db` (or your configured `DATABASE_URL`), `db/discovery/artwork.db`, the catalog indexes and `db/discovery/live.json` on persistent writable storage. Run `npm run db:backup` (optionally `npm run db:backup -- D:/private-backups`) to back up the accounts, metadata, artwork, rate limits, live catalog, base movie and TV indexes, and MovieLens license notice. The script checks SQLite integrity and records SHA-256 checksums, file sizes and missing optional files in a manifest only on success. Run `npm run db:backup:verify -- <backup-directory>` to check the version 2 manifest and its files before recovery. Older backups do not have these checksums. Keep the backup folder private and outside the public web root. For a consistent snapshot across all files, stop the server first; schedule backups and test restoration before launch. Run one long-lived Node server as the catalog writer; multi-instance or serverless deployments need a shared database, queue and rate limiting.

For recovery, first verify the backup and restore into a separate staging installation with the same application version. Map `accounts.db` to the configured `DATABASE_URL` file, `limits.db` to that file's `.limits.db` companion, and the remaining files to `db/discovery/`. With a custom `CATALOG_SYNC_FILE`, use that path for `live.json` and append `.artwork.db` and `.metadata.db` for the two caches. Use fresh destinations with no old SQLite WAL or SHM files. Keep the original databases intact until you have checked the staging site's catalog, profiles and saved titles. The environment configuration and secrets must be backed up separately through your deployment's secret management process.

When upgrading an existing installation, take a backup, stop the server, run `npm run db:push`, and restart the updated build. The report schema now retains reports from deleted accounts while removing their reporter association; the upgrade was checked on an isolated database with existing users and reports.

The project includes application security protections and integration checks. Rate limits persist in a separate SQLite file beside the account database (`.limits.db`); the health endpoint checks database and catalog availability. Moderation rejects stale removal decisions, reopens reports for removed content that is reposted, and supports searching and exporting the latest 1,000 matching audit entries as JSON. A password change endpoint requires the current password and revokes existing sessions. A password change form and independent penetration test remain outstanding before a public launch.

### Account email and recovery

Set `RESEND_API_KEY` and `MAIL_FROM` (a verified Resend sender) in the server environment and use the public HTTPS address in `NEXTAUTH_URL`. Setting the API key or `EMAIL_VERIFICATION_REQUIRED=1` requires verified email addresses at sign-in. Existing accounts must verify their own email before signing in once enforcement is enabled. Keep enforcement disabled for local development without a mail provider; email requests return an unavailable message until delivery is configured. Test real delivery before opening registration publicly.

Verification links expire after 24 hours; password recovery links expire after 30 minutes. Both require the mailbox owner to choose a password, expire after use, and revoke prior sessions. The database stores token digests rather than the links themselves. Recovery requests use a generic response and are rate limited. There is no MFA requirement. Register and verify the first administrator privately before opening the site to the public.

### Moderation evidence retention

Related reports resolved by a moderator's thread removal or profile field clearance each receive their own audit entry before the report can be reopened. The log retains the original reason, report identifier and evidence fingerprint; avatar images are not duplicated into the log.

Run `npm run db:audit-retention -- 365` to review the amount of resolved evidence and historical audit data older than a chosen number of days. The inventory includes pending content notices, open appeals and older resolved content cases. This is a read-only inventory, not an automatic deletion policy. Open cases and decisions for current bans must remain available. Define the retention period, appeal obligations and authorized evidence redaction or deletion process before public launch; apply the same policy to backups and exported audit records. Keep backups private and avoid indefinite retention by default once that policy is established.

## 📚 Data & Licensing

MovieLens 32M is licensed for non-commercial use; obtain permission or replace the dataset before commercial deployment. See `db/discovery/MOVIELENS-README.txt`. TVmaze data and Wikipedia text require the applicable CC BY-SA attribution and sharing terms. Artwork from Wikipedia and Apple may be copyrighted or restricted, so verify your rights before public distribution. Optional streaming services have their own licensing and regional coverage limits; Watchmode's free plan is restricted to non-commercial use and up to three countries.

## 🙌 Credits & References

- [Auditorium photograph by Andrii Solok](https://unsplash.com/photos/empty-red-cinema-seats-with-projector-beam-eg3kfOaN3U4), used under the [Unsplash License](https://unsplash.com/license).
- Sign-in background: [Pantages Hollywood night](https://commons.wikimedia.org/wiki/File:Pantages_Hollywood_night.jpg), Calstanhope, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Sign-up background: [Projector running](https://commons.wikimedia.org/wiki/File:Projector_running.jpg), Christian Razukas, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/). Both resized and converted to WebP; the projector image remains CC BY-SA 2.0.
- [MovieLens 32M dataset](https://grouplens.org/datasets/movielens/32m/) by GroupLens, non-commercial use; [TVmaze API](https://www.tvmaze.com/api), CC BY-SA.
- [Watchmode API](https://api.watchmode.com/docs) and [Streaming Availability API](https://docs.movieofthenight.com/) are optional regional availability sources.
- Apple Store data: [Apple iTunes Search API](https://performance-partners.apple.com/search-api). Original TV channel information: [TVmaze API](https://www.tvmaze.com/api). Regional search links: [JustWatch](https://www.justwatch.com/).
- The interface uses Bricolage Grotesque, Manrope, and Space Mono with [shadcn/ui](https://ui.shadcn.com/docs/tailwind-v4).
- Security references include the [Next.js support policy](https://nextjs.org/support-policy), [Next.js content security policy](https://nextjs.org/docs/app/guides/content-security-policy), [Prisma 7 upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7), [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), and [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

Built with ❤️ for movie lovers everywhere. 🎬✨
