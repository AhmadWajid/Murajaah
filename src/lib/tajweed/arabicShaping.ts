import type { Mark } from './study'

type ReadingRun = { text: string; topicId?: string; alternate: boolean }

// Edition offsets count code points. Treat every base and all its combining
// marks as one paintable unit, even when a rule only targets a vowel.
export function readingRuns(text: string, marks: readonly Mark[], offset = 0, sounds = false) {
  const letters = Array.from(text)
  const runs: ReadingRun[] = []
  let alternate = false
  let previous: Mark | undefined
  for (let start = 0; start < letters.length;) {
    let end = start + 1
    while (end < letters.length && /\p{M}/u.test(letters[end])) end++
    const mark = marks.find(m => m.start < offset + end && m.end > offset + start)
    if (mark !== previous) {
      alternate = sounds && !alternate && !!mark && previous?.topicId === mark.topicId && previous.end === mark.start
      previous = mark
    }
    const last = runs[runs.length - 1]
    const cluster = letters.slice(start, end).join('')
    if (last && last.topicId === mark?.topicId && last.alternate === alternate) last.text += cluster
    else runs.push({ text: cluster, topicId: mark?.topicId, alternate })
    start = end
  }
  return runs
}
