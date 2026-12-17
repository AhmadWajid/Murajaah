import type { Phrase } from './hifdh'

// For comparison only. The displayed text always comes from the reader.
function key(text: string) {
  return text.normalize('NFKD')
    .replace(/\bSAW\b/g, 'صلى الله عليه وسلم')
    .replace(/\[\d+\]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase()
}

function offsets(tokens: string[]) {
  let length = 0
  return [0, ...tokens.map(token => length += token.length)]
}

// Study indices are one-based. Match a complete phrase anchored to the start
// or end of the verse so repeated wording cannot jump to a different passage.
export function alignReaderText(reader: string, study: string[], phrase?: Phrase) {
  if (!reader) return null
  const tokens = Array.from(reader.matchAll(/\S+/gu))
  const visible = tokens.map(token => key(token[0]))
  const keys = study.map(key)
  const display = visible.join('')
  const source = keys.join('')
  const boundaries = offsets(keys)
  const positions = offsets(visible)
  const start = boundaries[(phrase?.enStart ?? 1)-1]
  const end = boundaries[phrase?.enEnd ?? study.length]
  if (start === end) return null
  let shift = 0
  if (display !== source) {
    const prefix = end < source.length && display.startsWith(source.slice(0, end))
    const suffix = start > 0 && display.endsWith(source.slice(start))
    // Neither side matches, or two possible placements disagree.
    if (!prefix && !suffix || prefix && suffix && display.length !== source.length) return null
    if (suffix) shift = display.length - source.length
  }
  if (!positions.includes(start + shift) || !positions.includes(end + shift)) return null

  // An abbreviation can span several source words, and vice versa.
  const result = []
  let index = (phrase?.enStart ?? 1)-1
  for (const [i,token] of tokens.entries()) {
    const a = positions[i] - shift, b = positions[i+1] - shift
    if (a < start || b > end || a === b) continue
    while (boundaries[index+1] <= a) index++
    const first = index+1
    while (boundaries[index+1] < b) index++
    result.push({ first, last: index+1, start: token.index, end: token.index + token[0].length })
  }
  return result
}
