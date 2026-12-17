import type { getAyahBreakdown } from './tajweedEngineService'
import { resolveOverlaps } from './unpack'

export type Breakdown = ReturnType<typeof getAyahBreakdown>
export type Occurrence = Breakdown['occurrences'][number]
export type Mark = Pick<Occurrence, 'start' | 'end' | 'topicId'>
export type StudyWord = { text: string; start: number; end: number; index: number; number: number }
export type Example = { item: Occurrence; words: StudyWord[] }

export function intersects(word: StudyWord, mark: Mark) {
  return mark.start < word.end && mark.end > word.start
}

// Preserve the edition offsets and sound indices. A rubʿ sign is printed
// in the verse but is not a word in the reading order.
export function studyGuide(data: Breakdown) {
  let start = 0, number = 0
  const words = data.pronunciation.map(({ text }, index) => {
    const end = start + Array.from(text).length
    const word = { text, index, start, end, number: text === '۞' ? 0 : ++number }
    start = end + 1
    return word
  })
  const rules = data.occurrences.filter(item => !item.superseded)
  const examples = rules.map(item => ({
    item, words: words.filter(w => w.number && intersects(w, item)),
  }))
  const marks = resolveOverlaps(rules).filter(mark => mark.topicId !== 'waqf')
  return { words, examples, marks, total: number }
}

export function locationLabel(words: StudyWord[]) {
  if (!words.length) return 'Ayah'
  return words.length === 1 ? 'Word ' + words[0].number : 'Words ' + words[0].number + '–' + words[words.length - 1].number
}

export function letterMarks(text: string, letter: string): Mark[] {
  return Array.from(text).flatMap((ch, start) =>
    ch.replace(/[أإؤئ]/u, 'ء') === letter ? [{start, end: start+1, topicId: 'letter'}] : []
  )
}
