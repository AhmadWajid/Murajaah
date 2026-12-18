import type { getAyahBreakdown } from './tajweedEngineService'
import { guidanceFor, type Guidance } from './guidance'
import { ruleTarget } from './targets'
import { resolveOverlaps } from './unpack'

export type Breakdown = ReturnType<typeof getAyahBreakdown>
export type Occurrence = Breakdown['occurrences'][number]
export type Mark = Pick<Occurrence, 'start' | 'end' | 'topicId'>
export type StudyWord = { text: string; start: number; end: number; index: number; number: number }
export type Example = {
  item: Occurrence
  target: Mark
  words: StudyWord[]
  related: Occurrence[]
  guidance: Guidance
  key: string
}

// Pair complementary classifications only on the same sound. Different
// letters, stop conditions and independent properties stay selectable.
function classification(item: Occurrence) {
  const id = item.hukumId
  if (item.ruleId === 'raa-tafkheem.1' || item.ruleId === 'raa-tarqeeq.1' || id.startsWith('raJoin') || id.startsWith('raStop'))
    return 'ra-'+item.start
  if (item.categoryId === 'tafkheem-ranks') return 'rank-'+item.start+'-'+(item.ruleId.endsWith('.3') ? 'stop' : 'vowel')
  if (item.topicId === 'noon-tanween' || item.topicId === 'meem-sakinah' ||
      id.startsWith('ikhfa-ghunnah-') || id.startsWith('mutamathilain-') ||
      id === 'mutajanisain-ikhfa-shafawi') return 'pair-'+item.start+'-'+item.end
  return item.ruleId+'-'+item.start+'-'+item.end
}

function order(item: Occurrence) {
  if (item.school === 'ibn-al-jazari') return 0
  if (item.topicId === 'letter-relations') return 3
  if (item.hukumId.startsWith('ikhfa-ghunnah-') || /^idgham-(kamil|naqis)-/.test(item.hukumId)) return 2
  return 1
}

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
  const families = new Map<string, Occurrence[]>()
  for (const rule of rules) {
    const key = classification(rule)
    const family = families.get(key) ?? []
    family.push(rule)
    families.set(key, family)
  }
  const examples: Example[] = []
  for (const family of families.values()) {
    family.sort((a,b) => order(a)-order(b))
    const [item, ...related] = family
    const sample = words.filter(w => w.number && intersects(w, item))
    if (!sample.length) continue
    const guidance = guidanceFor(family, sample[0])
    // Include the trigger in the example, without painting the next word
    // as part of the stretch or counting it in that word's filter.
    const next = words[sample[0].index+1]
    if (guidance.nextWord && sample.length === 1 && next?.number) sample.push(next)
    const key = family.map(s => s.ruleId).join('+')+'-'+(guidance.condition ?? '')+'-'+(guidance.title ?? '')
    examples.push({ item, target: ruleTarget(data.text, item), words: sample, related, guidance, key })
  }
  // Source spans can start on a preceding letter. Follow the highlighted
  // sound, keeping the source order for rules on the same target.
  examples.sort((a, b) => a.target.start - b.target.start || a.target.end - b.target.end)
  const marks = resolveOverlaps(rules.filter(s => s.topicId !== 'waqf').map(s => ruleTarget(data.text, s)))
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
