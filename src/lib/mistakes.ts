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
