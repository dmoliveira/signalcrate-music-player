import type { Track } from './model.ts'

function normalize(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

type SearchEntry = Pick<Track, 'title' | 'path' | 'artist' | 'album'>

function fieldsFor(track: SearchEntry) {
  return [track.title, track.artist, track.album, track.path].flatMap((value, index) => {
    if (!value) return []
    const text = normalize(value)
    const words = text.split(' ')
    return [{ text, words, joined: words.join(''), penalty: index * 3 }]
  })
}

// Immutable track objects keep their index until tags change or the library is released.
const cache = new WeakMap<SearchEntry, ReturnType<typeof fieldsFor>>()

// Bounded edit distance, including adjacent transpositions. Reuse three rows across words.
function edits(term: string, word: string, limit: number, rows: Uint16Array[]) {
  const n = term.length
  const m = Math.min(word.length, n + limit)
  if (m < n - limit) return limit + 1
  let [older, prev, current] = rows
  for (let j = 0; j <= m; j++) prev[j] = j
  for (let i = 1; i <= n; i++) {
    let best = i
    current[0] = i
    for (let j = 1; j <= m; j++) {
      let cost = Math.min(prev[j] + 1, current[j - 1] + 1, prev[j - 1] + Number(term[i - 1] !== word[j - 1]))
      if (i > 1 && j > 1 && term[i - 1] === word[j - 2] && term[i - 2] === word[j - 1]) {
        cost = Math.min(cost, older[j - 2] + 1)
      }
      current[j] = cost
      best = Math.min(best, cost)
    }
    if (best > limit) return limit + 1
    const swap = older
    older = prev
    prev = current
    current = swap
  }
  let distance = prev[m]
  for (let j = n; j < m; j++) distance = Math.min(distance, prev[j])
  return distance
}

export function matchTracks(query: string) {
  const phrase = normalize(query)
  if (!phrase) {
    const literal = query.trim().toLowerCase()
    return (track: SearchEntry) => [track.title, track.artist, track.album, track.path].some(s => s?.toLowerCase().includes(literal)) ? 0 : Infinity
  }
  const terms = [...new Set(phrase.split(' '))]
  // A share often repeats artist and directory names thousands of times per search.
  const distances = new Map<string, Map<string, number>>()
  const rows = Array.from({ length: 3 }, () => new Uint16Array(36))
  return (track: SearchEntry) => {
    let fields = cache.get(track)
    if (!fields) {
      fields = fieldsFor(track)
      cache.set(track, fields)
    }
    let score = 0
    for (const term of terms) {
      let best = Infinity
      for (const field of fields) {
        const at = field.text.indexOf(term)
        if (at !== -1) {
          const boundary = at === 0 || field.text[at - 1] === ' '
          const whole = boundary && (field.text.length === at + term.length || field.text[at + term.length] === ' ')
          best = Math.min(best, field.penalty + (whole ? 0 : boundary ? 2 : 6))
        } else if (term.length >= 3 && field.joined.includes(term)) {
          best = Math.min(best, field.penalty + 7)
        }
      }
      // Keep short words and numbers literal so track 1234 never matches track 1235.
      if (!Number.isFinite(best) && term.length >= 4 && term.length <= 32 && !/\p{N}/u.test(term)) {
        const limit = term.length >= 8 ? 2 : 1
        let known = distances.get(term)
        if (!known) {
          known = new Map()
          distances.set(term, known)
        }
        for (const field of fields) {
          for (const word of field.words) {
            let distance = known.get(word)
            if (distance === undefined) {
              distance = edits(term, word, limit, rows)
              known.set(word, distance)
            }
            if (distance <= limit) best = Math.min(best, 20 + field.penalty + distance * 5)
          }
        }
      }
      if (!Number.isFinite(best)) return Infinity
      score += best
    }
    if (fields[0]?.text === phrase) score -= 10
    else if (fields[0]?.text.startsWith(phrase)) score -= 5
    else if (fields[0]?.text.includes(phrase)) score -= 2
    return score
  }
}
