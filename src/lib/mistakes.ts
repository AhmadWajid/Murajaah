export interface MistakeData {
  timestamp: string
  surah: number
  ayah: number
  /** One-based TajweedWord.word positions. Omitted for a whole-ayah flag. */
  wordPositions?: number[]
}

export type Mistakes = Record<string, MistakeData | boolean>
export type MistakeSelection = 'ayah' | number[] | null

export function markedWords(mistake?: MistakeData | boolean) {
  return mistake && typeof mistake === 'object' ? mistake.wordPositions : undefined
}

// Preserve the edition's one-based positions even when a non-word symbol
// (such as the rub el hizb marker) precedes the phrase.
export function mistakeRange(words: { word: number; text: string }[], from: number, to: number) {
  const start = Math.min(from, to)
  const end = Math.max(from, to)
  return words.filter(w => w.text !== '۞' && w.word >= start && w.word <= end).map(w => w.word)
}

export function wordCountLabel(count: number) {
  return count === 1 ? '1 word' : count + ' words'
}

// Each position fits within the edition's longest ayah (128 tokens).
export function validWordPositions(value: unknown): value is number[] | undefined {
  return value === undefined || (Array.isArray(value) && value.length > 0 && value.length <= 128 &&
    value.every((n, i) => Number.isInteger(n) && n > 0 && n <= 128 && (!i || n > value[i - 1])))
}

export function updateMistake(mistakes: Mistakes, surah: number, ayah: number, selection: MistakeSelection): Mistakes {
  const next = { ...mistakes }
  const key = surah + ':' + ayah
  if (selection === null) {
    delete next[key]
  } else {
    const wordPositions = selection === 'ayah' ? undefined : [...new Set(selection)].sort((a, b) => a - b)
    if (!validWordPositions(wordPositions)) throw new Error('Invalid word selection')
    next[key] = { surah, ayah, timestamp: new Date().toISOString(), ...(wordPositions && { wordPositions }) }
  }
  return next
}

export function mistakesInVerseOrder(mistakes: Mistakes): MistakeData[] {
  const marks: MistakeData[] = []
  for (const [key, value] of Object.entries(mistakes)) {
    if (value === true) {
      // Older whole-ayah flags only stored the reference.
      const [surah, ayah] = key.split(':').map(Number)
      marks.push({ surah, ayah, timestamp: new Date().toISOString() })
    } else if (value && typeof value === 'object' && 'timestamp' in value) {
      marks.push(value)
    }
  }
  return marks.sort((a, b) => a.surah - b.surah || a.ayah - b.ayah)
}

export function groupMistakesBySurah(marks: MistakeData[]) {
  const grouped: Record<number, MistakeData[]> = {}
  for (const mark of marks) (grouped[mark.surah] ??= []).push(mark)
  for (const group of Object.values(grouped)) group.sort((a, b) => a.ayah - b.ayah)
  return grouped
}
