import type { MistakeData } from './mistakes'
import { validateAyahRange } from './quran'

export type PracticeMode = 'marks' | 'ayah' | 'read'

// The saved list is in Quran order. Opening practice in the reader picks
// the current ayah if marked, otherwise the next mark (wrapping at the end).
export function practiceQueue(ordered: MistakeData[], start: string, scope: number, pick?: string | null) {
  const selected = pick == null ? null : new Set(pick.split(','))
  const marks = ordered.filter(({surah, ayah}) =>
    (!selected || selected.has(String(surah)) || selected.has(surah + ':' + ayah)) &&
    (!scope || surah === scope) && Number.isInteger(surah) && Number.isInteger(ayah) &&
    validateAyahRange(surah, ayah, ayah))
  const [s, a] = start.split(':').map(Number)
  const index = marks.findIndex(({surah, ayah}) => surah > s || (surah === s && ayah >= a))
  return { marks, index: Math.max(0, index) }
}

export function practiceVisibility(mode: PracticeMode, revealed: boolean) {
  return {
    hideWords: !revealed && mode === 'ayah',
    hideMistake: !revealed && mode === 'marks',
  }
}

// A whole surah uses its number. Individual marks use their usual surah:ayah reference.
export function practiceSelection(groups: MistakeData[][], selected: Set<string>) {
  const picks: string[] = []
  for (const group of groups) {
    const refs = group.map(m => m.surah + ':' + m.ayah).filter(key => selected.has(key))
    if (refs.length && refs.length === group.length) picks.push(String(group[0].surah))
    else picks.push(...refs)
  }
  return picks.join(',')
}
