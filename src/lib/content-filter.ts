// Keep this deliberately small: film discussions often quote titles and dialogue.
// Whole-word checks avoid rejecting ordinary words that contain a blocked term.
const blocked = new Set(["fuck", "fucking", "fucker", "motherfucker", "cunt", "nigger", "nigga", "faggot", "kike", "chink", "retard", "tranny"])

export function hasOffensiveText(...values: (string | undefined)[]) {
  return values.some(value => {
    const text = (value ?? "").normalize("NFKC").toLowerCase().replace(/\p{Cf}/gu, "")
    return (text.match(/[\p{L}\p{N}]+/gu) ?? []).some(word => blocked.has(word))
  })
}
