import { getSurahName, SURAH_NAMES, validateAyahRange } from './quran'

export type ReviewVerse = {surah: number; ayah: number}
export type ReviewRange = {surah: number; surahName: string; ayahStart: number; ayahEnd: number}

// A review item is one contiguous range within one surah, even on a mixed page.
export function reviewRanges(verses: ReviewVerse[]) {
  const ranges: ReviewRange[] = []
  for (const {surah, ayah} of [...verses].sort((a,b) => a.surah - b.surah || a.ayah - b.ayah)) {
    const last = ranges.at(-1)
    if (last && last.surah === surah && ayah <= last.ayahEnd + 1) {
      last.ayahEnd = ayah
    } else {
      ranges.push({surah, surahName: getSurahName(surah), ayahStart: ayah, ayahEnd: ayah})
    }
  }
  return ranges
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\p{M}ـ\s’'\-]/gu, '').replace(/ٱ/g, 'ا')

export function reviewSearch(query: string) {
  const input = query.trim().replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15))
  const match = input.match(/^(.+?)\s*:\s*(\d+)(?:\s*[-–]\s*(\d+))?$/)
  const name = normalize(match?.[1] ?? input)
  const start = Number(match?.[2])
  const end = Number(match?.[3] ?? start)
  return Object.values(SURAH_NAMES).filter(s => {
    if (match && !validateAyahRange(s.number, start, end)) return false
    return /^\d+$/.test(name) ? s.number === Number(name) :
      [s.name, s.nameArabic, s.nameTranslation].some(text => normalize(text).includes(name))
  }).map(s => ({surah: s.number, surahName: s.name, ayahStart: match ? start : 1, ayahEnd: match ? end : s.ayahCount}))
}
