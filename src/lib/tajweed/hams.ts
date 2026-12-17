import type { Span } from './types'

// Local teaching cue, separate from the Quranpedia corpus. Hams is intrinsic,
// but the reader highlights only explicit sukoon in connected reading.
export const HAMS_LETTERS = 'فحثهشخصسكت'
export const hams = {
  topicId: 'hams',
  categoryId: 'hams-sakin',
  hukumId: 'hams-sukoon',
  ruleId: 'hams-sukoon.1',
}

export function hamsSpans(text: string): Span[] {
  const letters = Array.from(text)
  const spans: Span[] = []
  for (let i = 0; i < letters.length - 1; i++) {
    // The Uthmani edition uses the small high dotless head of khah.
    if (HAMS_LETTERS.includes(letters[i]) && /[\u06e1\u0652]/u.test(letters[i + 1])) {
      spans.push({ ...hams, start: i, end: i + 2 })
    }
  }
  return spans
}
