// One-based global ayah numbers, from https://api.alquran.cloud/v1/meta
// (Hafs, 604-page layout). No Quran text is normalized or re-indexed here.
import starts from '../../data/reader-index.json'
import { SURAH_NAMES } from './quran'

export const surahList = Object.values(SURAH_NAMES).map(s => ({
  number: s.number, englishName: s.name, name: s.nameArabic,
  numberOfAyahs: s.ayahCount, englishNameTranslation: s.nameTranslation,
  revelationType: s.revelationType,
}))
let total = 0
const chapters = surahList.map(s => {
  const start = total + 1
  total += s.numberOfAyahs
  return start
})

function section(boundaries: number[], number: number) {
  let lo = 0, hi = boundaries.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (boundaries[mid] <= number) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function reference(number: number) {
  const surah = section(chapters, number)
  return { surah, ayah: number - chapters[surah - 1] + 1 }
}

export function pageForAyah(surah: number, ayah: number) {
  if (!Number.isInteger(ayah) || ayah < 1 || !SURAH_NAMES[surah] || ayah > SURAH_NAMES[surah].ayahCount) return null
  return section(starts.pages, chapters[surah - 1] + ayah - 1)
}

export const rukuStarts = starts.rukus.map(reference)
export const juzStarts = starts.juzs.map(reference)
export const pageCount = starts.pages.length

export function pageReferences(page: number) {
  const first = starts.pages[page - 1]
  if (!first) return []
  const end = starts.pages[page] ?? total + 1
  return Array.from({ length: end - first }, (_, i) => {
    const number = first + i
    const { surah, ayah } = reference(number)
    return {
      number, surah: surahList[surah - 1], numberInSurah: ayah, page,
      juz: section(starts.juzs, number), ruku: section(starts.rukus, number),
      hizbQuarter: section(starts.hizbQuarters, number), manzil: section(starts.manzils, number),
      sajda: starts.sajdas.includes(number),
    }
  })
}
