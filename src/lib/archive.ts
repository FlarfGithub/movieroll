import type { Title, TitleType } from "./titles"

function archiveEntry(type: TitleType, tmdbId: number, title: string, year: number, rating: number, image: string, genreIds: number[], overview: string): Title {
  return { type, tmdbId, title, year, rating, posterPath: "/" + image + ".jpg", backdropPath: null, genreIds, overview }
}

export const archive = [
  archiveEntry("movie", 157336, "Interstellar", 2014, 8.5, "gEU2QniE6E77NI6lCU6MxlNBvIx", [878, 12, 18], "A pilot leaves a failing Earth on a mission through a wormhole and across the edges of time."),
  archiveEntry("movie", 496243, "Parasite", 2019, 8.5, "7IiTTgloJzvGI1TAYymCfbfl3vT", [35, 53, 18], "Two families become entangled when a young tutor takes a job in a wealthy household."),
  archiveEntry("movie", 693134, "Dune: Part Two", 2024, 8.1, "1pdfLvkbY9ohJlCjQH2CZjjYVvJ", [878, 12], "Paul Atreides joins the Fremen and confronts the future he has seen for himself and Arrakis."),
  archiveEntry("movie", 120467, "The Grand Budapest Hotel", 2014, 8, "eWdyYQreja6JGCzqHWXpWHDrrPo", [35, 18], "A fastidious concierge and his lobby boy race to recover a missing painting in a changing Europe."),
  archiveEntry("movie", 335984, "Blade Runner 2049", 2017, 7.6, "gajva2L0rPYkEWjzgFlBXCAVBE5", [878, 18, 9648], "A discovery sends a young blade runner searching for a predecessor who vanished decades earlier."),
  archiveEntry("movie", 329865, "Arrival", 2016, 7.6, "pEzNVQfdzYDzVK0XqxERIw2x2se", [878, 18, 9648], "A linguist tries to communicate with mysterious visitors as the world edges toward conflict."),
  archiveEntry("movie", 244786, "Whiplash", 2014, 8.4, "7fn624j5lj3xTme2SgiLCeuedmO", [18, 10402], "A promising drummer faces a relentless instructor at an elite music conservatory."),
  archiveEntry("movie", 680, "Pulp Fiction", 1994, 8.5, "vQWk5YBFWF4bZaofAbv0tShwBvQ", [80, 53], "A series of entangled stories follows hitmen, a boxer and a pair of small-time thieves in Los Angeles."),
  archiveEntry("movie", 129, "Spirited Away", 2001, 8.5, "jUo8cNmU400WtZiJss45HNXlQ2e", [16, 14, 10751], "A girl must find her way through a bathhouse for spirits to free her parents and return home."),
  archiveEntry("movie", 348, "Alien", 1979, 8.2, "vfrQk5IPloGg1v9Rzbh2Eg3VGyM", [27, 878], "The crew of a cargo ship follows a distress signal and brings something aboard."),
  archiveEntry("movie", 278, "The Shawshank Redemption", 1994, 8.7, "9cqNxx0GxF0bflZmeSMuL5tnGzr", [18, 80], "Two prisoners form a decades-long friendship inside a Maine penitentiary."),
  archiveEntry("movie", 545611, "Everything Everywhere All at Once", 2022, 7.7, "u68AjlvlutfEIcpmbYpKcdi09ut", [28, 12, 878], "A laundromat owner discovers she can borrow skills from other versions of herself across the multiverse."),
  archiveEntry("movie", 134, "O Brother, Where Art Thou?", 2000, 7.3, "2YztYilviFCYcEtDAnrOstUWGie", [12, 35, 80], "Three escaped prisoners follow a winding road through Depression-era Mississippi."),
  archiveEntry("movie", 4348, "Pride & Prejudice", 2005, 8, "o8UhmEbWPHmTUxP0lMuCoqNkbB3", [18, 10749], "Elizabeth Bennet reconsiders her first impressions of a proud young landowner."),
  archiveEntry("movie", 239, "Some Like It Hot", 1959, 8.1, "hVIKyTK13AvOGv7ICmJjK44DTzp", [35, 10749, 80], "Two musicians on the run join an all-women band heading for Florida."),
  archiveEntry("movie", 581, "Dances with Wolves", 1990, 7.8, "hw0ZEHAaTqTxSXGVwUFX7uvanSA", [12, 18, 37], "A Civil War lieutenant stationed on the frontier befriends a Lakota community."),
  archiveEntry("movie", 424, "Schindler’s List", 1993, 8.6, "sF1U4EUQS8YHUYjNl3pMGNIQyr0", [18, 36, 10752], "A German industrialist uses his factory to protect Jewish workers in Nazi-occupied Poland."),
  archiveEntry("tv", 1396, "Breaking Bad", 2008, 9.0, "anFx9aTOOYqgS3v7x3R84Kz67ly", [18, 80], "A high school chemistry teacher enters the drug trade after a life-changing diagnosis."),
  archiveEntry("tv", 136315, "The Bear", 2022, 8.2, "eKfVzzEazSIjJMrw9ADa2x8ksLz", [18, 35], "A fine-dining chef returns to Chicago to run his family’s sandwich shop."),
  archiveEntry("tv", 42009, "Black Mirror", 2011, 8.3, "seN6rRfN0I6n8iDXjlSMk1QjNcq", [18, 9648, 10765], "An anthology explores the ways new technology can alter ordinary human choices."),
  archiveEntry("tv", 2316, "The Office", 2005, 8.6, "dg9e5fPRRId8PoBE0F6jl5y85Eu", [35], "A documentary crew follows the everyday routines of a paper company in Scranton."),
  archiveEntry("tv", 70523, "Dark", 2017, 8.4, "wiiyc3m6HKaQhFBYeuM7ySCNQsG", [18, 80, 9648, 10765], "A missing child brings generations of secrets to the surface in a small German town."),
  archiveEntry("tv", 87108, "Chernobyl", 2019, 8.7, "hlLXt2tOPT6RRnjiUmoxyG1LTFi", [18], "Scientists, workers and officials confront the consequences of a nuclear disaster."),
  archiveEntry("tv", 1429, "Attack on Titan", 2013, 8.7, "hTP1DtLGFamjfu8WqjnuQdP1n4i", [16, 18, 10759, 10765], "Young soldiers defend their walled city against the giants beyond it."),
  archiveEntry("tv", 60625, "Rick and Morty", 2013, 8.7, "owhkU6KRqdXoUQpjV8uyZGPtX58", [16, 35, 10759, 10765], "A scientist and his grandson travel through strange worlds and alternate realities."),
  archiveEntry("tv", 1438, "The Wire", 2002, 8.6, "4lbclFySvugI51fwsyxBTOm4DqK", [18, 80], "Baltimore’s police, institutions and street corners intersect across a sprawling investigation."),
  archiveEntry("tv", 19885, "Sherlock", 2010, 8.5, "7WTsnHkbA0FaG6R9twfFde0I9hl", [18, 80, 9648], "A detective and an army doctor investigate impossible cases in contemporary London."),
  archiveEntry("tv", 94605, "Arcane", 2021, 8.7, "87C0wecB8bHb1PsrKBI4kJiEkgV", [16, 10759, 10765], "Two sisters take opposing paths in a divided city where a new invention is changing the balance of power."),
]
