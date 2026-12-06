"""Build the local discovery catalog. MovieLens is for non-commercial use; TVmaze data is CC BY-SA."""
import argparse, csv, io, json, re, time, subprocess, zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "db" / "discovery"
OUT.mkdir(parents=True, exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument("--full-movies", action="store_true", help="Download the much larger MovieLens 32M dataset")
parser.add_argument("--tv-pages", type=int, default=24, help="Number of TVmaze index pages; use 0 for the full index")
parser.add_argument("--only", choices=["movies", "tv"])
args = parser.parse_args()

def get(url):
    for attempt in range(4):
        result = subprocess.run(["node", str(ROOT / "scripts" / "download-catalog.mjs"), url], capture_output=True)
        if result.returncode == 0: return result.stdout
        if result.returncode == 44: return None
        time.sleep(2 ** attempt)
    raise RuntimeError("Could not retrieve " + url + ": " + result.stderr.decode(errors="replace"))
def save(name, items):
    path = OUT / (name + ".json")
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temporary.replace(path)
    print(f"{name}: {len(items):,} titles", flush=True)

if args.only != "tv":
    name = "ml-32m" if args.full_movies else "ml-latest-small"
    with zipfile.ZipFile(io.BytesIO(get(f"https://files.grouplens.org/datasets/movielens/{name}.zip"))) as archive:
        def rows(file):
            with archive.open(f"{name}/{file}.csv") as stream:
                yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8"))
        # Existing IDs are opaque keys, retained so saved titles and shared links still resolve.
        old_path = OUT / "movies.json"
        existing = json.loads(old_path.read_text(encoding="utf-8")) if old_path.exists() else []
        old_names = defaultdict(list)
        for item in existing:
            old_names[(item["title"].casefold(), item["year"])].append(item["tmdbId"])
        old_native = {item["movieLensId"]: item["tmdbId"] for item in existing if "movieLensId" in item}
        reserved = {item["tmdbId"] for item in existing}
        movies = {item["tmdbId"]: item for item in existing}
        assigned = set()
        sums = defaultdict(float)
        counts = defaultdict(int)
        for r in rows("ratings"):
            sums[r["movieId"]] += float(r["rating"]) * 2
            counts[r["movieId"]] += 1
        for r in rows("movies"):
            mid = r["movieId"]
            tags = [("Sci-Fi" if tag == "Sci-Fi" else "Music" if tag == "Musical" else tag) for tag in r["genres"].split("|") if tag != "(no genres listed)"]
            match = re.search(r"\s*\((\d{4})\)\s*$", r["title"])
            year = int(match.group(1)) if match else None
            title = r["title"][:match.start()].strip() if match else r["title"]
            title = re.sub(r"^(.*), (The|A|An)$", r"\2 \1", title)
            if not title or not year or year < 1920: continue
            votes = counts[mid]
            native_id = int(mid)
            prior = old_names.get((title.casefold(), year), [])
            key = old_native.get(native_id)
            if key is None:
                key = prior[0] if len(prior) == 1 and prior[0] not in assigned else 500_000_000 + native_id
                if key >= 1_000_000_000 or (key in reserved and key not in prior):
                    raise RuntimeError(f"Local key collision for MovieLens title {native_id}")
            if key in assigned:
                raise RuntimeError(f"Duplicate local key for MovieLens title {native_id}")
            assigned.add(key)
            item = dict(type="movie", tmdbId=key, movieLensId=native_id, title=title, year=year, rating=round(sums[mid]/votes, 2) if votes else None, voteCount=votes, ratingSource="MovieLens", genreIds=[], genres=tags, posterPath=None, backdropPath=None, overview=None)
            movies[key] = item
        save("movies", list(movies.values()))
        (OUT / "MOVIELENS-README.txt").write_bytes(archive.read(f"{name}/README.txt"))

if args.only != "movies":
    def page(number):
        payload = get(f"https://api.tvmaze.com/shows?page={number}")
        return json.loads(payload) if payload else None
    if args.tv_pages:
        # Find the last existing ID page, then take evenly spaced pages across the full index.
        low, high = 0, 1
        while page(high) is not None:
            low, high = high, high * 2
        while low + 1 < high:
            middle = (low + high) // 2
            if page(middle) is None: high = middle
            else: low = middle
        numbers = sorted(set(round(i * low / max(1, args.tv_pages - 1)) for i in range(args.tv_pages)))
        with ThreadPoolExecutor(max_workers=4) as executor:
            batches = list(executor.map(page, numbers))
    else:
        batches = []
        number = 0
        while True:
            with ThreadPoolExecutor(max_workers=4) as executor:
                batch = list(executor.map(page, range(number, number + 4)))
            batches.extend(p for p in batch if p is not None)
            if any(p is None for p in batch): break
            number += 4
    import html
    shows = {}
    for batch in batches:
        for show in batch or []:
            if not show.get("name") or not show.get("premiered"): continue
            year = int(show["premiered"][:4])
            if year < 1920: continue
            rating = (show.get("rating") or {}).get("average")
            tags = list(show.get("genres") or [])
            tags = [{"Science-Fiction":"Sci-Fi", "Children":"Family", "Sports":"Sport"}.get(tag,tag) for tag in tags]
            kind = show.get("type")
            if kind in {"Animation", "Documentary", "Reality", "Talk Show", "Game Show", "Sports"}:
                tags.append({"Reality":"Reality-TV","Talk Show":"Talk-Show","Game Show":"Game-Show","Sports":"Sport"}.get(kind,kind))
            image = show.get("image") or {}
            summary = html.unescape(re.sub(r"<[^>]*>", "", show.get("summary") or ""))[:3600]
            shows[show["id"]] = dict(type="tv", tmdbId=1000000000+show["id"], title=show["name"], year=year, rating=rating if rating and 0 < rating <= 10 else None, ratingSource="TVmaze", genreIds=[], genres=sorted(set(tags)), posterPath=image.get("medium"), backdropPath=None, overview=summary or None)
    save("tv", list(shows.values()))

