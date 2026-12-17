export type Phrase = { start: number; end: number; enStart: number; enEnd: number }
export type WordLink = {
  tokens: number[]
  indirect: boolean
  context: boolean
  expression?: [number, number]
  passage?: [number, number]
  quranCom?: { text: string; range?: [number, number] }
}
export interface StudyAyah {
  prefix: string
  words: string[]
  links: WordLink[]
  chunks: Phrase[]
  translation: string
  footnotes: string
  context?: { range: [number, number]; quote: string }[]
}
export interface StudyChapter {
  chapter: number
  version: string
  status: 'draft'
  schema: 1
  edition: 'uthmani-hafs'
  source: 'english_hilali_khan'
  ayahs: Record<string, StudyAyah>
  meaningUnits: [string, string][]
}

// Local files are compiled and checked by the Hifdh pipeline.
export const hasStudyData = (surah: number) => Number.isInteger(surah) && surah >= 1 && surah <= 114
const chapters = new Map<number, Promise<StudyChapter>>()

export function loadStudyChapter(surah: number) {
  if (!hasStudyData(surah)) return Promise.reject(new Error('Unknown chapter'))
  const existing = chapters.get(surah)
  if (existing) return existing
  const request = fetch(`/hifdh/${surah}.json`).then(async response => {
    if (!response.ok) throw new Error('Study data unavailable')
    const data: StudyChapter = await response.json()
    if (data.chapter !== surah || data.schema !== 1 || data.edition !== 'uthmani-hafs' ||
        data.source !== 'english_hilali_khan' || data.status !== 'draft') throw new Error('Unexpected study edition')
    return data
  })
  chapters.set(surah, request)
  request.catch(() => chapters.delete(surah))
  return request
}

// Source ranges are one-based. Never attach English positions to a different Arabic text.
export function studyFor(chapter: StudyChapter, ref: string, text: string) {
  const entry = chapter.ayahs[ref]
  if (!entry || entry.prefix + entry.words.join(' ') !== text ||
      entry.links.length !== entry.words.length) throw new Error('Study text mismatch')
  const english = entry.translation.split(/\s+/u)
  let ar = 1, en = 1
  for (const p of entry.chunks) {
    if (ar !== p.start || en !== p.enStart || p.end < ar || p.enEnd < en ||
        p.end > entry.words.length || p.enEnd > english.length) throw new Error('Study phrase mismatch')
    for (let i = ar; i <= p.end; i++) {
      const link = entry.links[i-1]
      if (link.quranCom) {
        const {text,range} = link.quranCom
        if (!link.passage || typeof text !== 'string' || !text.trim()) throw new Error('Study gloss mismatch')
        if (range) {
          const [a,b] = range
          if (!Number.isInteger(a) || !Number.isInteger(b) || a < ar || a > i || b < i || b > p.end ||
              entry.links.slice(a-1,b).some(({quranCom: other}) => other?.range?.[0] !== a ||
                other.range[1] !== b || other.text.toLowerCase() !== text.toLowerCase())) {
            throw new Error('Study gloss range mismatch')
          }
        }
      }
      if (link.passage) {
        const [start,end] = link.passage
        if (!link.indirect || !Number.isInteger(start) || !Number.isInteger(end) ||
            start < ar || start > i || end < i || end > p.end) throw new Error('Study context mismatch')
      }
      if (link.expression) {
        const [first,last] = link.expression
        if (!Number.isInteger(first) || !Number.isInteger(last) || first < en || last > p.enEnd ||
            link.tokens.some(t => t < first || t > last)) throw new Error('Study expression mismatch')
      }
      if (!link.tokens.length || link.tokens.some(i => !Number.isInteger(i) || i < en || i > p.enEnd)) {
        throw new Error('Study word mismatch')
      }
    }
    ar = p.end + 1
    en = p.enEnd + 1
  }
  if (ar !== entry.words.length + 1 || en !== english.length + 1) throw new Error('Incomplete study text')
  const number = Number(ref.split(':')[1])
  const connects = (boundary: number) => chapter.meaningUnits.some(([a,b]) =>
    Number(a.split(':')[1]) <= boundary && Number(b.split(':')[1]) > boundary)
  return { entry, english, version: chapter.version,
    from: connects(number-1) ? chapter.chapter + ':' + (number-1) : undefined,
    through: connects(number) ? chapter.chapter + ':' + (number+1) : undefined }
}
export type Study = ReturnType<typeof studyFor>

// Keep a shared translation together. Only merge short, consecutive matches
// whose source tokens also form a continuous excerpt. For a wider indirect
// match, use the intact phrase and keep its direct word links available.
export function wordMeanings(entry: StudyAyah, phrase: Phrase) {
  const { start, end, enStart, enEnd } = phrase
  const links = entry.links.slice(start - 1, end)
  return links.map((link, index) => {
    if (link.quranCom) {
      // The token positions describe the surrounding Hilali & Khan passage.
      // Only the separately attributed gloss describes this word or group.
      const [first,last] = link.quranCom.range ?? [start+index,start+index]
      return {start:first, end:last, tokens:link.tokens, shared:first!==last, wider:true,
        quranCom:link.quranCom.text}
    }
    // A wider source passage gives context for unresolved words. Do not
    // let it absorb the independent direct matches inside the same passage.
    if (link.passage) {
      return { start: link.passage[0], end: link.passage[1], tokens: link.tokens, shared: true, wider: true }
    }
    // A chain of overlapping links must give the same result from either end.
    const related = new Set(link.tokens)
    for (const token of related) {
      for (const other of links) {
        if (!other.passage && other.tokens.includes(token)) other.tokens.forEach(t => related.add(t))
      }
    }
    const shared = links.flatMap((other, i) => !other.passage && related.has(other.tokens[0]) ? [i] : [])
    const first = shared[0], last = shared[shared.length - 1]
    const tokens = [...related].sort((a,b) => a-b)
    if (shared.length > 1 && shared.length <= 3 && last-first+1 === shared.length &&
        tokens.length === tokens[tokens.length-1]-tokens[0]+1) {
      return { start: start+first, end: start+last, tokens, shared: true }
    }
    if (link.indirect) {
      return { start, end, tokens: Array.from({ length: enEnd-enStart+1 }, (_,i) => enStart+i), shared: true }
    }
    return { start: start+index, end: start+index, tokens: link.tokens, shared: link.context }
  })
}

export function wordExcerpt(tokens: number[], english: string[]) {
  return tokens.map((i, j) => (j && tokens[j - 1] !== i - 1 ? '… ' : '') + english[i - 1]).join(' ')
}
