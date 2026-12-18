import type { Span } from './types'

// Offsets in this edition are BMP Arabic. Pause signs are combining marks
// too, but describe the boundary rather than the preceding consonant.
export function letterEnd(text: string, start: number) {
  let end = start + 1
  while (end < text.length && /\p{M}/u.test(text[end]) && !/[ۖ-ۛ]/u.test(text[end])) end++
  return end
}

// Corpus spans describe the pattern that matched, including its evidence.
// Only the affected sound should compete for ink. Preserve the source range
// for word filters, paired classifications, stop conditions and inspection.
export function ruleTarget(text: string, span: Span): Span {
  const { start, end, hukumId: id, topicId, categoryId } = span
  const sample = text.slice(start, end)
  function letter(index: number) {
    if (index < 0) return span
    return { ...span, start: start + index, end: letterEnd(text, start + index) }
  }

  if (topicId === 'qalqalah' || categoryId === 'tafkheem-ranks') return letter(0)
  if (id.startsWith('raa-') || /^ra[A-Z]/.test(id)) return letter(sample.lastIndexOf('ر'))
  if (id === 'imala' && text.startsWith('ىٰ', end)) return { ...span, end: end + 2 }

  // The next consonant determines how the n/m is read. Keep the whole
  // pair in the example, including for the secondary name of the same rule.
  if (topicId === 'noon-tanween' || topicId === 'meem-sakinah' ||
      id.startsWith('ikhfa-ghunnah-') || id === 'mutajanisain-ikhfa-shafawi' ||
      /^mutamathilain-idgham-kamil\.2[4-8]$/.test(span.ruleId) ||
      span.ruleId === 'mutamathilain-izhar.29') return letter(0)

  if (topicId !== 'madd') return span
  if (id.startsWith('seven-alefs')) return letter(sample.lastIndexOf('ا'))
  if (id === 'leen-yaa' || id === 'leen-waw') return letter(sample.length - 1)
  if (id === 'madd-muttasil' || id.startsWith('madd-lazim-kalimi')) {
    const sign = sample.indexOf('ٓ')
    if (sign > 0) return letter(sign - 1)
  }
  if (['madd-tabee-kalimi', 'madd-badal', 'shortened', 'badal'].includes(id)) {
    const carrier = /[اويىٰۦۥ](?=[ۤۜ]?$)/u.exec(sample)
    if (carrier) return letter(carrier.index)
  }
  return span
}
