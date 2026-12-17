import { getSurahName } from './quran'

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
